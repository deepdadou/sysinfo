# @mazhu/sysinfo

Cross-platform CLI system information tool. Displays CPU, memory, disk, and network info with colored output.

## Install

```bash
npm install -g @mazhu/sysinfo
```

## Usage

```bash
sysinfo [command] [options]
```

### Commands

| Command | Description |
|---------|-------------|
| `sysinfo cpu`  | Show CPU information |
| `sysinfo mem`   | Show memory information |
| `sysinfo disk`  | Show disk/storage information |
| `sysinfo net`   | Show network information |
| `sysinfo all`   | Show all system information (default) |
| `sysinfo json`  | Output all information as JSON |
| `sysinfo help`  | Show help message |

### Options

- `--no-color`   Disable colored output
- `--help, -h`   Show help
- `--version, -v` Show version

## Examples

```bash
sysinfo           # show all info
sysinfo cpu       # CPU only
sysinfo mem       # memory only
sysinfo disk      # disk only
sysinfo net       # network only
sysinfo json      # JSON output
sysinfo --no-color   # no colors
```

## Features

- 🖥️ **CPU**: Model, cores, speed, architecture, usage %
- 🧠 **Memory**: Total, used, free with progress bar
- 💾 **Disk**: Per-mount capacity, usage, free space
- 🌐 **Network**: Interface, IP address, MAC address
- 🎨 **Colorful output** with automatic color support detection
- 📦 **JSON output** for scripting
- 🪟 **Cross-platform**: macOS, Linux, Windows

## License

MIT
