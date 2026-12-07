const TIMING_NAMES = [
    'deep timer',
    'ticker',
    'no timer',
    'flood 1',
    'flood 2',
];
const FILTER_NAMES = [
    'filter:off',
    'filter:black and white',
    'filter:smooth left',
    'filter:smooth right',
    'filter:smooth up',
    'filter:smooth down',
    'filter:smooth',
    'filter:random smooth',
    'filter:mosaic',
    'filter:plasma',
    'filter:edge',
];
const GAMMA_NAMES = [
    'gamma correction off',
    'low gamma correction',
    'medium gamma correction',
    'high gamma correction',
];
function createMenuState() {
    return {
        screen: 'title',
        selected: 0,
        returnScreen: 'titleMenu',
        message: '',
        messageReturn: 'titleMenu',
        slotAction: 'load',
    };
}
function createOptions() {
    return {
        speedMeter: false,
        blood: false,
        gamma: 0,
        paletteFade: false,
        sound: true,
        filter: 0,
        timing: 0,
    };
}
function titleMenuItems() {
    return [
        { id: 'start', label: 'start new game' },
        { id: 'load', label: 'load saved game' },
        { id: 'quit', label: 'quit game' },
    ];
}
function inGameMenuItems() {
    return [
        { id: 'start', label: 'start new game' },
        { id: 'load', label: 'load saved game' },
        { id: 'save', label: 'save current game' },
        { id: 'options', label: 'game options' },
        { id: 'quit', label: 'quit game' },
    ];
}
/** The four episode rows from EPISODE.DAT; only Factory is playable in the demo. */
function episodeMenuItems() {
    return [
        { id: 'factory', label: 'factory' },
        { id: 'dreamland', label: 'dreamland' },
        { id: 'dieDie', label: 'die, die!' },
        { id: 'whoMe', label: 'who me?!' },
    ];
}
/**
 * The original options screen has only two rows: help and timing. The speed
 * meter/blood/gamma/fade/sound/filter switches are F-key toggles, each confirmed
 * by a short HUD-font message, rather than menu entries.
 */
function optionMenuItems(options) {
    return [
        { id: 'help', label: 'help' },
        { id: 'timing', label: TIMING_NAMES[options.timing] },
        { id: 'mainMenu', label: 'main menu' },
    ];
}
function moveSelection(state, delta, itemCount) {
    if (itemCount <= 0)
        return;
    state.selected = (state.selected + delta + itemCount * 100) % itemCount;
}
function showMessage(state, message, returnScreen) {
    state.message = message;
    state.messageReturn = returnScreen;
    state.returnScreen = returnScreen;
    state.screen = 'message';
}
