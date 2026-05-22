const fs = require('fs');

function getExports(dllPath) {
    const buf = fs.readFileSync(dllPath);
    let elfanew = buf.readUInt32LE(0x3c); // PE header offset
    let signature = buf.readUInt32LE(elfanew);
    if (signature !== 0x00004550) throw new Error("Not a PE file");

    // Optional Header
    let magic = buf.readUInt16LE(elfanew + 24);
    let is64 = magic === 0x20B;
    let exportDirOffset = is64 ? elfanew + 24 + 112 : elfanew + 24 + 96;

    let exportRVA = buf.readUInt32LE(exportDirOffset);
    let exportSize = buf.readUInt32LE(exportDirOffset + 4);
    if (exportRVA === 0) return [];

    // Section Headers
    let numSections = buf.readUInt16LE(elfanew + 6);
    let sizeOfOptionalHeader = buf.readUInt16LE(elfanew + 20);
    let sectionTableOffset = elfanew + 24 + sizeOfOptionalHeader;

    function rvaToOffset(rva) {
        for (let i = 0; i < numSections; i++) {
            let secRVA = buf.readUInt32LE(sectionTableOffset + i * 40 + 12);
            let secSize = buf.readUInt32LE(sectionTableOffset + i * 40 + 8);
            let secOffset = buf.readUInt32LE(sectionTableOffset + i * 40 + 20);
            if (rva >= secRVA && rva < secRVA + secSize) {
                return rva - secRVA + secOffset;
            }
        }
        return 0;
    }

    let exportOffset = rvaToOffset(exportRVA);
    let numNames = buf.readUInt32LE(exportOffset + 24);
    let addressOfNamesRVA = buf.readUInt32LE(exportOffset + 32);
    let addressOfNamesOffset = rvaToOffset(addressOfNamesRVA);

    let exports = [];
    for (let i = 0; i < numNames; i++) {
        let nameRVA = buf.readUInt32LE(addressOfNamesOffset + i * 4);
        let nameOffset = rvaToOffset(nameRVA);
        // read ASCII string
        let end = nameOffset;
        while (buf[end] !== 0) end++;
        exports.push(buf.toString('ascii', nameOffset, end));
    }
    return exports;
}

const dllPath = require('path').join(__dirname, '../resources/SVBCameraSDK.dll');
console.log(getExports(dllPath).filter(x => x.startsWith('SVB')).join('\n'));
