/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

import type { ResourceInfo } from "./structs/misc.js";
import type {
    ConnectionStatusResponse,
    MessageFromServiceWorker,
    MessageToServiceWorker,
} from "./structs/serviceWorker.js";

// Puts a request into the cache.
async function putInCache(request: Request, response: Response) {
    const cache = await caches.open("v1");
    await cache.put(request, response);
}

async function requestFallback(fallbackUrl: URL) {
    const fallbackResponse = await caches.match(fallbackUrl);
    if (fallbackResponse) {
        return fallbackResponse;
    }
    // when even the fallback response is not available,
    // there is nothing we can do, but we must always
    // return a Response object
    return new Response("Web Server could not be reached", {
        status: 408,
        headers: { "Content-Type": "text/plain" },
    });
}

// Sees to see if a resource is cached. If its not, then request and add it into the server.
async function cacheFirst(
    request: Request,
    preloadResponsePromise: Promise<Response>,
    fallbackUrl: URL,
) {
    // First try to get the resource from the cache
    const responseFromCache = await caches.match(request);
    if (responseFromCache) {
        return responseFromCache;
    }

    // Next try to use the preloaded response, if it's there
    // NOTE: Chrome throws errors regarding preloadResponse, see:
    // https://bugs.chromium.org/p/chromium/issues/detail?id=1420515
    // https://github.com/mdn/dom-examples/issues/145
    // To avoid those errors, remove or comment out this block of preloadResponse
    // code along with enableNavigationPreload() and the "activate" listener.
    const preloadResponse = await preloadResponsePromise;
    if (preloadResponse) {
        console.log(`status ${preloadResponse}`);
        if (preloadResponse.status === 404) {
            return requestFallback(fallbackUrl);
        }
        putInCache(request, preloadResponse.clone());
        return preloadResponse;
    }

    // Next try to get the resource from the network
    try {
        const responseFromNetwork = await fetch(request.clone());
        if (responseFromNetwork.status === 404) {
            return requestFallback(fallbackUrl);
        }
        // response may be used only once
        // we need to save clone to put one copy in cache
        // and serve second one
        putInCache(request, responseFromNetwork.clone());
        return responseFromNetwork;
    } catch (_error) {
        return requestFallback(fallbackUrl);
    }
}

// Requests from the server. If available, caches the response and returns it. If the server isn't available, returns the cached result.
async function cacheSecond(
    request: Request,
    preloadResponsePromise: Promise<Response>,
) {
    // First try to use the preloaded response, if it's there
    // NOTE: Chrome throws errors regarding preloadResponse, see:
    // https://bugs.chromium.org/p/chromium/issues/detail?id=1420515
    // https://github.com/mdn/dom-examples/issues/145
    // To avoid those errors, remove or comment out this block of preloadResponse
    // code along with enableNavigationPreload() and the "activate" listener.
    const preloadResponse = await preloadResponsePromise;
    if (preloadResponse) {
        console.log(`status ${preloadResponse}`);

        // store the preloaded response in the cache
        putInCache(request, preloadResponse.clone());
        return preloadResponse;
    }

    // Next try to get the resource from the network
    try {
        const responseFromNetwork = await fetch(request.clone());

        // response may be used only once
        // we need to save clone to put one copy in cache
        // and serve second one
        putInCache(request, responseFromNetwork.clone());
        return responseFromNetwork;
    } catch (_error) {
        // As a last ditch effort, try to get the resource from the cache
        const responseFromCache = await caches.match(request);
        if (responseFromCache) {
            return responseFromCache;
        }

        return new Response("Web Server could not be reached", {
            status: 408,
            headers: { "Content-Type": "text/plain" },
        });
    }
}

/**
 * Adds a list of resources to the cache. If a resource is a folder, recursively add all the folders to the cache.
 * @param {string[]} resources The resources to add.
 */
async function addResourcesToCache(resources: string[]) {
    const todo = resources.concat(); // clone resources (concat with nothing just clones)
    const resourceFiles: string[] = [];
    while (todo.length !== 0) {
        const resource = todo.pop();
        if (resource === undefined) {
            break;
        }
        if (resource.endsWith("/")) {
            const request: ResourceInfo[] = await (
                await fetch(resource)
            ).json();
            for (const resourceInfo of request) {
                switch (resourceInfo.type) {
                    case "file":
                        resourceFiles.push(resource + resourceInfo.name);
                        break;
                    case "directory":
                        todo.push(`${resource}${resourceInfo.name}/`);
                        break;
                    case "other":
                }
            }
        } else {
            resourceFiles.push(resource);
        }
    }
    const cache = await caches.open("v1");
    await cache.addAll(resourceFiles);
}

const PREFETCHED_RESOURCES = ["/templates/", "/static/", "/index.html"];

// The install event listener. It adds the resources needed to the cache.
self.addEventListener("install", (event) => {
    event.waitUntil(addResourcesToCache(PREFETCHED_RESOURCES));
});

// The fetch event listener. When any resource is fetched, the event listener will be called.
self.addEventListener("fetch", (event) => {
    // only cache GET requests
    if (event.request.method !== "GET") {
        return;
    }

    // cache for later requests to the backend api
    if (new URL(event.request.url).pathname.startsWith("/api/")) {
        cacheSecond(event.request, event.preloadResponse);
    }

    event.respondWith(
        cacheFirst(
            event.request,
            event.preloadResponse,
            new URL(`${self.location.origin}/static/404.html`),
        ),
    );
});

let active_client_id: string | null = null;

// This event listener listens for ownership requests, and responds to them.
// The first page to get ownership keeps it.
self.addEventListener("message", async (e: ExtendableMessageEvent) => {
    if (!(e.source instanceof Client)) return;
    const data: MessageToServiceWorker = e.data;
    if (data.type !== "claim_client") return;
    if (
        active_client_id === null ||
        (await self.clients.get(active_client_id)) === undefined
    ) {
        active_client_id = e.source.id;
        const response: MessageFromServiceWorker = {
            type: "ownership_response",
            ownership_taken: true,
        };
        e.source.postMessage(response);
    } else {
        const response: MessageFromServiceWorker = {
            type: "ownership_response",
            ownership_taken: false,
        };
        e.source.postMessage(response);
    }
});

// Event listener listens when a notification is clicked.
// If it recieves a click, it sents the callback to the active client.
self.addEventListener("notificationclick", async (event: NotificationEvent) => {
    if (active_client_id === null) return;

    const client = await self.clients.get(active_client_id);

    if (client === undefined) return;

    const message: MessageFromServiceWorker = {
        type: "native_notification_callback",
        notification_id: event.notification.tag,
    };

    client.postMessage(message);
});

// This event listener listens for connection check requests, and responds to them with a ConnectionStatusResponse.
self.addEventListener("message", async (e: ExtendableMessageEvent) => {
    if (!(e.source instanceof Client)) return;
    const data: MessageToServiceWorker = e.data;
    if (data.type !== "check_connection") return;

    const connectionCheck = await fetch("/api/v1/status");

    // respond the only way we know how: sending a message via the dedicated channel
    const response: ConnectionStatusResponse = {
        type: "connection_status_response",
        connected: connectionCheck.status === 200,
    };

    e.source.postMessage(response);
});
