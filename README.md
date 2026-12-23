# Solder Web

[Solder](https://github.com/anlaco/solder), a free visual programming language inspired by LabVIEW, in a web page: open
a URL, draw a program and run it, with nothing to install.

**Use it: <https://anlaco.com/solder-web/>**, in a recent Chrome, Edge or Firefox. It can be
installed as an app, and then opens with no connection.

**Status:** 0.1.0-beta. It works like Solder's docked view on the desktop: a tab for each OVI, with its Front Panel and
Block Diagram, one at a time or side by side. Open the examples, make, edit, save and run OVIs, with their subOVIs. It
is also used by touch, on a tablet or a phone. Your files stay in your browser; upload and download them as you like.
Projects keep the OVIs of a program together. Global variables, files, instruments and libraries are not in it yet.

This repository holds only what Solder needs to live in a browser. The language, the compiler and the editor are
Solder's, used from a published release without changing them. Instruments, DAQ hardware and native libraries need
Solder's desktop version.

```bash
git clone --recurse-submodules https://github.com/anlaco/solder-web.git
npm install
npm start
```

> LabVIEW is a trademark of National Instruments. Solder is an independent project, not affiliated with or endorsed by
> National Instruments.

License: [AGPL-3.0-only](LICENSE).
