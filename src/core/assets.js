let embedded = null;
const decodedFiles = new Map();
/** Switch asset loading from HTTP fetches to the embedded base64 files. */
function installEmbeddedAssets(payload) {
    embedded = payload;
}
function decodeBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++)
        bytes[i] = binary.charCodeAt(i);
    return bytes;
}
async function loadManifest() {
    if (embedded)
        return embedded.manifest;
    const response = await fetch('/assets/manifest.json');
    if (!response.ok) {
        throw new Error(`Could not load asset manifest: HTTP ${response.status}`);
    }
    return (await response.json());
}
async function loadBytes(relativePath) {
    if (embedded) {
        const cached = decodedFiles.get(relativePath);
        if (cached)
            return cached;
        const value = embedded.files[relativePath];
        if (value === undefined)
            throw new Error(`Missing embedded asset: ${relativePath}`);
        const bytes = decodeBase64(value);
        decodedFiles.set(relativePath, bytes);
        return bytes;
    }
    const response = await fetch(`/assets/${relativePath}`);
    if (!response.ok) {
        throw new Error(`Could not load ${relativePath}: HTTP ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
}
