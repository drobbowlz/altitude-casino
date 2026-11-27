import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';
import fs from 'fs';
const [,, input, output, ver = '1.0.0'] = process.argv;
const [a, b, c] = ver.split('.').map(Number);
const exe = PELibrary.NtExecutable.from(fs.readFileSync(input), { ignoreCert: true });
const res = PELibrary.NtExecutableResource.from(exe);
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync('icon.ico'));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, iconFile.icons.map(i => i.data));
const vi = ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: 'Altitude Casino', ProductName: 'Altitude Casino', CompanyName: 'Altitude',
  OriginalFilename: 'AltitudeCasino.exe', InternalName: 'AltitudeCasino', LegalCopyright: 'Play money only', FileVersion: ver, ProductVersion: ver,
});
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(output, Buffer.from(exe.generate()));
console.log('stamped', output);
