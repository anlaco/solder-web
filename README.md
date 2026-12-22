# Solder Web

[Solder](https://github.com/anlaco/solder), a free visual programming language inspired by LabVIEW, in a web page: open
a URL, draw a program and run it, with nothing to install.

**Status:** just started. There is no page to use yet.

This repository holds only what Solder needs to live in a browser. The language, the compiler and the editor are
Solder's, used from a published release without changing them. Instruments, DAQ hardware and native libraries need
Solder's desktop version.

```bash
git clone --recurse-submodules <this repository>
npm test
```

> LabVIEW is a trademark of National Instruments. Solder is an independent project, not affiliated with or endorsed by
> National Instruments.

License: [AGPL-3.0-only](LICENSE).
