import { sendUINotification } from "./notifications.js";
import type {
    ChangeNameRequest,
    LobbyJoinRequest,
    LobbyResponse,
    MakeLobbyRequest,
    PublicUserInfo,
    UserTokenResponse,
} from "./structs/api.js";
import { MessageType } from "./structs/misc.js";
import type { MessageFromServiceWorker } from "./structs/serviceWorker.js";
import type {
    ClientAuthenticationMessage,
    ClientRequestMessage,
    ClientSendChatMessage,
    ClientSendLocationMessage,
    ServerMessage,
    Uuid,
} from "./structs/websocket.js";

/**
 * Shows a native notification.
 *
 * @param title - The notification title
 * @param body - The notification body
 * @param callback_id - An id to send to the notification.
 * @param persistent - If the notification should be made persistent (not autoclosable)
 * However, is not supported in Safari.
 */
export async function showNotification(
    title: string,
    body?: string,
    callback_id?: string,
    persistent?: boolean,
    icon?: URL,
    badge?: URL,
    callback?: () => unknown,
) {
    const result = await Notification.requestPermission();

    if (result === "granted") {
        const registration = await navigator.serviceWorker.ready;

        const options: NotificationOptions = {};

        if (body !== undefined) {
            options.body = body;
        }

        if (callback_id !== undefined) {
            options.tag = callback_id;
        }

        if (callback !== undefined) {
            if (options.tag === undefined) {
                options.tag = crypto.randomUUID().toString();
            }
            addNotificationCallback(options.tag, callback);
        }

        if (persistent !== undefined) {
            options.requireInteraction = persistent;
        }

        if (icon !== undefined) {
            options.icon = icon.toString();
        }

        if (badge !== undefined) {
            options.badge = badge.toString();
        }

        registration.showNotification(title, options);
    }
}

/**
 *  Gets a new user ID.
 *
 * @returns the session token, or null if a session token could not be made
 */
export async function getNewUserId() {
    const response = await fetch("/api/v1/user/new", {
        method: "POST",
    });
    if (response.ok) {
        const tokenResponse: UserTokenResponse = await response.json();
        const userAuthToken = `${tokenResponse.id}$${tokenResponse.secret}`;
        console.debug(`Got new user auth token: ${userAuthToken}`);
        localStorage.setItem("userId", tokenResponse.id);
        localStorage.setItem("userSecret", tokenResponse.secret);
        return tokenResponse.id;
    } else {
        console.log("Couldn't get session token.");
        return null;
    }
}

/**
 * Gets a user's information
 *
 * @param userId The uuid of the user to fetch
 *
 * @returns A {@link PublicUserInfo} object, containing user data. Returns null if the user info cannot be found, due to network error or 404.
 */
export async function getUserInfo(userId: string) {
    const response = await fetch(`/api/v1/user/info?user_id=${userId}`, {
        credentials: "omit",
    });
    if (response.ok) {
        const infoResponse: PublicUserInfo = await response.json();
        return infoResponse;
    } else if (response.status === 502) {
        throw new Error("backend not reachable due to gateway error");
    } else if (response.status === 404) {
        console.log(
            `Couldn't get user info for user ${userId}, since response code was ${response.status}.`,
        );
        return null;
    } else {
        throw new Error("backend could not be reached, is there internet?");
    }
}

/**
 * Gets your own user's info
 *
 * @throws if you don't have a user
 *
 * @returns A {@link PublicUserInfo} object, containing user data. Returns null if your user info cannot be found, due to network error or 404.
 */
export async function getSelfUserInfo() {
    const user_id = localStorage.getItem("userId");
    if (user_id === null) {
        throw new Error("tries to get self users info without a self user");
    }
    return await getUserInfo(user_id);
}

/**
 * Gets all the lobbies.
 *
 * @throws If the lobbies could not be fetched because network error or otherwise
 *
 * @returns All the lobbies available.
 */
export async function getAllLobbies(): Promise<LobbyResponse[]> {
    //get lobby data
    const response = await fetch("/api/latest/lobby/all");
    if (!response.ok) {
        throw new Error(
            `Failed to get lobbies: Status code from fetching lobbies is ${response.status}`,
        );
    }

    //create list of lobbies
    return (await response.json()) as LobbyResponse[];
}

/**
 * Changes the current user's name. The new name must be a valid name.
 */
export async function changeSelfName(name: string): Promise<Response> {
    const body: ChangeNameRequest = {
        new_name: name,
    };

    const url = new URL("/api/v1/user/change_name", location.href);

    return fetch(url, {
        method: "POST",
        headers: [getAuthHeader(), ["Content-Type", "application/json"]],
        body: JSON.stringify(body),
    });
}
/**
 * Gets a single lobby.
 *
 * @param lobby_id the id of the lobby to try and fetch
 * @throws If the lobbies could not be fetched because network error or otherwise
 *
 * @returns The lobby, or null if there is no lobby with that name.
 */
export async function getLobby(
    lobby_id: string,
): Promise<LobbyResponse | null> {
    // construct a url with parameters
    const url = new URL("/api/latest/lobby/single", location.href);
    url.searchParams.append("lobby_id", lobby_id);

    // perform the actual fetch
    const response = await fetch(url);

    // parse the response
    if (response.status === 404) {
        // lobby not found
        return null;
    }
    if (!response.ok) {
        throw new Error(
            `Failed to get lobbies: Status code from fetching lobbies is ${response.status}`,
        );
    }

    //create list of lobbies
    return (await response.json()) as LobbyResponse;
}

/**
 * Create a new lobby. The current user must not be part a lobby,
 * and will be the lobby leader of the new lobby.
 *
 * @param name (optional) - A name for the new lobby. If omitted, a random lobby will be made.
 * @param secret (optional) - A secret for the new lobby. If omitted, the lobby will be public.
 *
 * @throws If the user is not signed in.
 * @throws If a user is already in a lobby.
 *
 * @returns A {@link LobbyResponse} that represents the lobby just created.
 */
export async function makeLobby(
    game_type: string,
    game_capacity: number,
    game_config: Map<string, number | string | boolean>,
    name?: string,
    secret?: string,
) {
    // Construct request body
    const body: MakeLobbyRequest = {
        game_type_id: game_type,
        game_capacity: game_capacity,
        game_config: Object.fromEntries(game_config),
    };
    if (name) {
        body.name = name;
    }
    if (secret) {
        body.secret = secret;
    }

    // do the fetch
    const response = await fetch("/api/v1/lobby/new", {
        method: "POST",
        headers: [getAuthHeader(), ["Content-Type", "application/json"]],
        body: JSON.stringify(body),
    });

    if (response.ok) {
        return (await response.json()) as LobbyResponse;
    }
    throw new Error(
        `${response.status} error while making a new lobby: ${response.json()}`,
    );
}

/**
 * Gets an auth token from localStorage
 *
 * @private
 * @returns The auth token to pass in an Bearer Authorization header
 */
function getAuthToken(): `${Uuid}$${Uuid}` {
    const user_id = localStorage.getItem("userId") as Uuid;
    const user_secret = localStorage.getItem("userSecret") as Uuid;
    if (user_id === null || user_secret === null) {
        throw new Error(`trying to call joinLobby without being logged in`);
    }
    return `${user_id}$${user_secret}`;
}

/**
 * Gets an auth string from localStorage
 *
 * @private
 * @returns The auth string to pass in an Authorization header
 */
function getAuthString() {
    const user_token = getAuthToken();
    return `Bearer ${user_token}`;
}

/**
 * Gets an auth header from localStorage
 *
 * @private
 * @returns A [string, string] pair to pass into headers array
 */
function getAuthHeader(): [string, string] {
    return ["Authorization", getAuthString()];
}

export interface ApiError {
    type: "client_issue" | "incorrect_password" | "other";
    pretty?: string;
}

/**
 * Joins a lobby, given a lobbies uuid or not.
 *
 * @param id The lobbies uuid
 * @param secret The lobbies secret, only if it's a private lobby
 *
 * @throws {@link ApiError}
 * This exception is thrown if you have not joined the lobby for some reason or other.
 */
export async function joinLobby(id: string, secret?: string) {
    // Construct request body
    const body: LobbyJoinRequest = {
        lobby_id: id,
    };
    if (secret) {
        body.lobby_secret = secret;
    }

    // do the fetch
    const response = await fetch("/api/v1/lobby/join", {
        method: "POST",
        headers: [getAuthHeader(), ["Content-Type", "application/json"]],
        body: JSON.stringify(body),
    });
    if (response.status === 400) {
        throw {
            type: "client_issue",
            pretty: `Could not join lobby ${id} because of a client error: ${JSON.stringify(await response.json())}.`,
        };
    } else if (response.status === 403) {
        throw {
            type: "incorrect_password",
            pretty: `Could not join lobby ${id} because the password was not specified or incorrect.`,
        };
    } else if (!response.ok) {
        throw {
            type: "other",
            pretty: `${response.status} error trying to join lobby ${id}: ${JSON.stringify(await response.json())}`,
        };
    }

    await getSelfUserInfo();
}

/**
 * Leaves the current lobby. The current user must be part a lobby.
 *
 * @throws If the user is not signed in.
 * @throws If a user is not in a lobby.
 *
 * @returns true if a lobby was left
 *
 */
export async function leaveLobby() {
    // do the fetch
    const response = await fetch("/api/v1/lobby/leave", {
        method: "POST",
        headers: [getAuthHeader(), ["Content-Type", "application/json"]],
    });

    if (response.ok) {
        return true;
    }
    throw `${response.status} error while leaving current lobby: ${JSON.stringify(await response.json())}`;
}

export type Type = "string" | "number" | "boolean";

export interface GameInfo {
    name: string;
    game_id: string;
    player_range: [number, number];
    config: Map<string, [string, Type]>;
}

/**
 * Gets the possible game types
 *
 *
 *
 * @returns a list of GameInfo objects
 *
 */
export async function getGameData(): Promise<GameInfo[]> {
    return new Promise((resolve, _reject) =>
        resolve([
            {
                name: "Sample Game",
                game_id: "sample_game",
                player_range: [0, 500],
                config: new Map([
                    ["welcome_message", ["Welcome message", "string"]],
                    ["time_to_hide", ["Time to Hide (minutes):", "number"]],
                    [
                        "points_for_hiding",
                        ["Points per minute hidden:", "number"],
                    ],
                    [
                        "points_for_seeking",
                        ["Points per hider found:", "number"],
                    ],
                ]),
            },
        ]),
    );
}

export async function check_connection(): Promise<boolean> {
    const returnPromise: Promise<boolean> = new Promise(
        (executor: (value: boolean) => void, _) => {
            const connection_checker = (e: MessageEvent) => {
                const data: MessageFromServiceWorker = e.data;
                if (data.type !== "connection_status_response") return;
                navigator.serviceWorker.removeEventListener(
                    "message",
                    connection_checker,
                );
                executor(data.connected);
            };

            navigator.serviceWorker.addEventListener(
                "message",
                connection_checker,
            );
        },
    );

    return returnPromise;
}

/**
 * Deletes a notification.
 *
 * @param id The callback_id of the notification to close.
 */
export async function deleteNotification(id: string) {
    const registration = await navigator.serviceWorker.ready;

    const notifications = await registration.getNotifications({ tag: id });

    for (const notification of notifications) {
        notification.close();
    }
}

const notificationCallbacks: Map<string, (() => unknown)[]> = new Map();

/** Adds a callback to a notification.
 *
 * @param id - callback_id of the notification to attach the callback to.
 * @param callback - Function to call when the notification is clicked.
 */
async function addNotificationCallback(id: string, callback: () => unknown) {
    const thing = notificationCallbacks.get(id);

    if (thing === undefined) {
        notificationCallbacks.set(id, [callback]);
    } else {
        thing.push(callback);
    }
}

// listens a notification click event from the serviceworker. If a click event
// is found and there is a callback in the callback map, cal the callback
navigator.serviceWorker.addEventListener("message", (e: MessageEvent) => {
    const data: MessageFromServiceWorker = e.data;
    if (data.type !== "native_notification_callback") return;

    const callbacks = notificationCallbacks.get(data.notification_id);

    if (callbacks !== undefined) {
        for (const callback of callbacks) {
            callback();
        }
    }
});

// Client side Websocket things are defined here:

// makes a URL for the websocket

const wsUri = new URL("/api/v1/websocket/", window.location.href);

// actually opens the websocket
const webSocket: WebSocket = new WebSocket(wsUri);
// variable that keeps track of the authentication state of the websocket
let webSocketAuthenticated = false;

// add the handleMessage function as an event listener on the websocket
webSocket.addEventListener("message", handleMessage, { passive: true });

// adds a close event so that we can see (in the log) when the websocket dies
// or closes
webSocket.addEventListener("close", (event) => {
    if (event.wasClean) {
        console.log(
            `Closed cleanly, code=${event.code}, reason=${event.reason}`,
        );
    } else {
        console.log(
            `Connection died, code=${event.code}, reason: ${event.reason}`,
        );
    }
});

export const GAME_EVENT_INTERFACE = new EventTarget();

export interface ChatMessageData {
    message: string;
    room_id: string;
    system: boolean;
    author?: Uuid;
}

// function that handles a message from the websocket
function handleMessage(event: MessageEvent<string>) {
    const message: ServerMessage = JSON.parse(event.data);
    if (message.type === "status") {
        switch (message.status) {
            case "connection established":
                // Send user auth, if we have it.
                try {
                    authenticateWebSocket(getAuthToken());
                } catch (error) {
                    if (error instanceof Error) {
                        console.warn(`authstring is not in localstorage, websocket will not work
                            make sure to call authenticateWebSocket(token) after you have gotten a token`);
                    } else {
                        throw error;
                    }
                }
                break;
            case "authenticated":
                // set auth status
                webSocketAuthenticated = true;
                requestAllGameItems();
                break;
        }
    } else if (message.type === "error") {
        switch (message.category) {
            case "authentication":
                console.error(message.status);
                break;
            case "chat":
                console.error(message.message);
                break;
        }
    } else if (message.type === "chat") {
        if ("message" in message) {
            // oh we got a message!
            const message_info: ChatMessageData = {
                message: message.message,
                room_id: message.room_id,
                system: false,
            };
            if (message.author_id === -1) {
                message_info.system = true;
            } else {
                message_info.author = message.author_id;
            }
            const event = new CustomEvent("chat_message", {
                detail: message_info,
            });
            GAME_EVENT_INTERFACE.dispatchEvent(event);
        } else {
            // modify chatroom permissions
            const event = new CustomEvent("modify_chatroom", {
                detail: message.data,
            });
            GAME_EVENT_INTERFACE.dispatchEvent(event);
        }
    } else if (message.type === "map") {
        switch (message.action) {
            case "update_marker":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("update_map_markers", {
                        detail: message.data,
                    }),
                );
                break;
            case "delete_marker":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("delete_map_markers", {
                        detail: message.ids,
                    }),
                );
                break;
        }
    } else if (message.type === "scoreboard") {
        switch (message.action) {
            case "update":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("update_scoreboards", {
                        detail: message.data,
                    }),
                );
                break;
            case "delete":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("delete_scoreboards", {
                        detail: message.id,
                    }),
                );
                break;
        }
    } else if (message.type === "timer") {
        switch (message.action) {
            case "update":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("update_timers", { detail: message.data }),
                );
                break;
            case "delete":
                GAME_EVENT_INTERFACE.dispatchEvent(
                    new CustomEvent("delete_timers", { detail: message.id }),
                );
                break;
        }
    } else if (message.type === "notification") {
        GAME_EVENT_INTERFACE.dispatchEvent(
            new CustomEvent("update_timers", {
                detail: {
                    notification_text: message.text,
                    notification_level: message.level,
                    should_be_native: message.native,
                },
            }),
        );
    } else {
        console.error(`Unknown message ${message}, ignoring.`);
    }
}

/**
 * Authenticates the websocket, given an auth token.
 * @param token The auth token to authenticate with.
 */
export function authenticateWebSocket(token: `${Uuid}$${Uuid}`) {
    const message: ClientAuthenticationMessage = {
        type: "authentication",
        token: token,
    };
    webSocket.send(JSON.stringify(message));
}

/**
 * Request All game items
 * @requires webSocketAuthenticated
 */
function requestAllGameItems() {
    if (!webSocketAuthenticated) {
        console.warn(
            "tried to request all game items without the websocket being authenticated",
        );
    } else {
        for (const requestType of ["timer", "scoreboard"]) {
            const message: ClientRequestMessage = {
                type: requestType as "timer" | "scoreboard",
                action: "request_all",
            };
            webSocket.send(JSON.stringify(message));
        }
    }
}

/**
 * Sends a chat message, given the message string.
 * @param message The message to send.
 * @param chatroom_id The chatroom to send the message into.
 */
export function sendChatMessage(message: string, chatroom_id: Uuid) {
    const to_send: ClientSendChatMessage = {
        type: "chat",
        message: message,
        room_id: chatroom_id,
    };

    if (webSocketAuthenticated) {
        webSocket.send(JSON.stringify(to_send));
    }
}

// setup sending location
navigator.geolocation.watchPosition(
    sendPosition,
    () => {
        sendUINotification("error getting location", MessageType.Error);
    },
    {
        enableHighAccuracy: true,
    },
);

function sendPosition(position: GeolocationPosition) {
    //console.log("got position", position);
    if (webSocketAuthenticated) {
        const to_send: ClientSendLocationMessage = {
            type: "map",
            location: {
                accuracy: position.coords.accuracy,
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                time: position.timestamp,
            },
        };
        if (position.coords.speed) {
            to_send.location.speed = position.coords.speed;
        }
        if (position.coords.altitude) {
            to_send.location.altitude = position.coords.altitude;
        }
        if (position.coords.altitudeAccuracy) {
            to_send.location.altitude_accuracy =
                position.coords.altitudeAccuracy;
        }
        if (position.coords.heading) {
            to_send.location.heading = position.coords.heading;
        }
        webSocket.send(JSON.stringify(to_send));
    } else {
        /*
        console.error(
            "could not send geolocation data because websocket is not authenticated at: ",
            position.timestamp,
        );
        */
    }
}
