// This is the type of a message to a service worker.
// It is a union of different types, each with their own "type" class;

export type MessageToServiceWorker = ClientClaimMessage | ClientConnectionCheck;
// The client claim message is a message type of a client that claims the service worker.
// This is the client that will recieve notification click events.
// You can claim the service worker's notification events if:
// 1. There is no other active client that has claimed events previously
// 2. You are an active client

export interface ClientClaimMessage {
    type: "claim_client";
}

export interface ClientConnectionCheck {
    type: "check_connection";
}

// a message sent from the frontend code to the service worker
// could be of multiple types. the type is specified by the type property

export type MessageFromServiceWorker =
    | NativeNotificationClicked
    | OwnershipResponse
    | ConnectionStatusResponse;
// A response from the service worker when a notification was clicked

export interface NativeNotificationClicked {
    type: "native_notification_callback";
    notification_id: string; // the callback_id of the notification that was clicked
}
// A response from the service worker that responds to an ownership request

export interface OwnershipResponse {
    type: "ownership_response";
    ownership_taken: boolean; // says if the ownership request was accepted
}

export interface ConnectionStatusResponse {
    type: "connection_status_response";
    connected: boolean;
}
