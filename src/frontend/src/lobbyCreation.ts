/*
Code for Lobby Creation menu.
Exports initializeLobbyCreationPage
*/

import {
    makeLobby as createLobbyBackend,
    type GameInfo,
    getGameData as getGameDataBackend,
} from "./api.js";

import { getPageContent, setPageContent } from "./dynamicPages.js";

//map of data (game settings and their valid types/ranges) for all games
//stored as id, gameInfo pair
const gameData = new Map<string, GameInfo>();

export async function initializeLobbyCreationPage() {
    await setupGameData();
    await makeButtonsInteractable();
    addInputErrorHandlers();

    //don't show error bubbles on form invalidation
    const fullForm = document.querySelector(
        ".create-lobby-wrapper",
    ) as HTMLFormElement;

    fullForm.addEventListener(
        "invalid",
        (event) => {
            event.preventDefault();
        },
        true,
    );
    fullForm.addEventListener("submit", (event) => {
        event.preventDefault();
    });
}

//Gets game data from backend, adds to select element,
//and sets up select element for creating settings fields when selection is made
async function setupGameData() {
    //select dropdown
    const gameTypeSelect = document.getElementById(
        "game-type-select",
    ) as HTMLSelectElement;

    //get backend game data
    const backendGameData = await getGameDataBackend();
    for (const data of backendGameData) {
        //add game data to map
        gameData.set(data.game_id, data);

        //add game data to game type dropdown
        const gameOption = document.createElement("option");
        gameOption.innerHTML = data.name;
        gameOption.id = data.game_id;
        gameOption.value = data.game_id;
        gameTypeSelect.append(gameOption);
    }

    gameTypeSelect.addEventListener("input", async () => {
        if (gameTypeSelect.value !== "internal_default") {
            //remove default "select game type" option, if it was selected
            const defaultOption = document.getElementById(
                "default-game-option",
            );
            if (defaultOption) {
                defaultOption.remove();
            }

            //enable button
            const createLobbyButton = document.getElementById(
                "create-lobby",
            ) as HTMLButtonElement;
            createLobbyButton.disabled = false;

            const currentGameOption = gameData.get(
                gameTypeSelect.value,
            ) as GameInfo;

            await updateCreateLobbyGameOptions(currentGameOption);
            addInputErrorHandlers();
        }
    });
}

//Adds game settings fields underneath selection element
async function updateCreateLobbyGameOptions(currentGame: GameInfo) {
    const gameContentWrapper = document.getElementById(
        "create-game-settings-wrapper",
    ) as HTMLDivElement;
    //clear current wrapper content
    gameContentWrapper.innerHTML = "";

    //get max values for the game
    const min = currentGame.player_range[0];
    const max = currentGame.player_range[1];

    //get div for max input
    const maxInputTemplate = (await getPageContent(
        "createLobby",
        "max-input-template",
    )) as HTMLElement;
    const maxInputElement = maxInputTemplate.querySelector(
        "input",
    ) as HTMLInputElement;

    //set max of input to max of game
    maxInputElement.max = max.toString();
    maxInputElement.min = min.toString();

    //add max input to game wrapper
    gameContentWrapper.append(maxInputTemplate);

    //iterate over other input fields to add
    const gameFields = currentGame.config;
    for (const [fieldId, data] of gameFields) {
        const fieldName = data[0];
        const fieldType = data[1];

        //get element data
        const elementTemplate = (await getPageContent(
            "createLobby",
            `input-template-${fieldType}`,
        )) as HTMLElement;
        const label = elementTemplate.querySelector(
            "label",
        ) as HTMLLabelElement;
        const input = elementTemplate.querySelector(
            "input",
        ) as HTMLInputElement;

        //set input data
        label.htmlFor = fieldName;
        label.innerHTML = fieldName;
        input.name = fieldName;
        input.id = fieldId;
        input.type = fieldType;

        //add input field
        gameContentWrapper.append(elementTemplate);
    }
}

/**
 Makes all lobby-inputs show error message when input changes (if input invalid)
 */
function addInputErrorHandlers() {
    const inputList = document.querySelectorAll(
        ".lobby-input",
    ) as NodeListOf<HTMLInputElement>;
    for (const input of inputList) {
        input.oninput = () => {
            editErrorMessage(input);
        };
    }
}

//Adds event listeners for buttons on page
async function makeButtonsInteractable() {
    //Return to lobby page button
    const returnButton = document.getElementById(
        "return-lobby-list",
    ) as HTMLButtonElement;
    returnButton.addEventListener("click", () => {
        setPageContent("lobbies", "", "lobby-main");
    });

    //Create lobby page button
    const createButton = document.getElementById(
        "create-lobby",
    ) as HTMLButtonElement;
    createButton.addEventListener("click", async () => {
        await createLobby();
    });
}

//create lobby and redirect user to game page, if successful
async function createLobby() {
    //don't continue if input fields invalid
    const fullForm = document.querySelector(
        ".create-lobby-wrapper",
    ) as HTMLFormElement;

    fullForm.requestSubmit();

    if (!fullForm.reportValidity()) {
        //get all invalid inputs and show error message
        const inputList = document.querySelectorAll(
            ".lobby-input:user-invalid",
        ) as NodeListOf<HTMLInputElement>;
        for (const input of inputList) {
            editErrorMessage(input);
        }
        return;
    }

    //get lobby name value, throw error if it doesn't exist
    const lobbyName = (
        document.getElementById("username-input") as HTMLInputElement
    ).value;

    //get lobby password value, if it exists
    const lobbySecret = (
        document.getElementById("password-input") as HTMLInputElement
    ).value;

    //get max players value, throw error if it doesn't exist
    const maxPlayers = parseInt(
        (document.getElementById("max-player-input") as HTMLInputElement).value,
        10,
    );
    //get lobby game type
    const lobbyGameType = (
        document.getElementById("game-type-select") as HTMLSelectElement
    ).value;

    //map to contain config values for to-be-created lobby
    const gameConfigValues: Map<string, number | string | boolean> = new Map();

    //config for current game type
    const gameFields = (gameData.get(lobbyGameType) as GameInfo).config;

    for (const [valueName, valueData] of gameFields) {
        //type for current config value
        const valueType = valueData[1];

        //raw value of input field storing the config value
        const inputValueRaw = (
            document.getElementById(valueName) as HTMLInputElement
        ).value;

        //throw error if field empty
        let inputValue: string | number | boolean;

        //convert input to a number if type is a number
        if (valueType === "number") {
            inputValue = parseInt(inputValueRaw, 10);
        } else {
            inputValue = inputValueRaw;
        }

        //set config value in map
        gameConfigValues.set(valueName, inputValue);
    }

    //attempt to create lobby in backend
    const createdLobby = await createLobbyBackend(
        lobbyGameType,
        maxPlayers,
        gameConfigValues,
        lobbyName,
        lobbySecret,
    );

    //join lobby in frontend
    globalThis.currentLobby = createdLobby;
    localStorage.setItem("currentLobby", JSON.stringify(createdLobby));
    await setPageContent("gameLobbyInfo");
}

//show error text for invalid inputs
function editErrorMessage(input: HTMLInputElement) {
    //get and show validation text in element that would contain error text
    const errorField = input.nextElementSibling as HTMLSpanElement;
    errorField.textContent = input.validationMessage;
}
