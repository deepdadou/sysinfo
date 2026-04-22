#!/usr/bin/env node

/**
 * sysinfo - Cross-platform system information CLI tool
 * Author: Mike Wang
 */

const os = require('os');
const { execSync } = require('child_process');

// ─── Colors ────────────────────────────────────────────────────────────────
const C = {
  reset:   '\x1b[0m',
  bold:    '\x1b[1m',
  dim:     '\x1b[2m',
  red:     '\x1b[31m',
  green:   '\x1b[32m',
  yellow:  '\x1b[33m',
  blue:    '\x1b[34m',
  magenta: '\x1b[35m',
  cyan:    '\x1b[36m',
  white:   '\x1b[37m',
  gray:    '\x1b[90m',
};

// Detect color support
const supportsColor = () => {
  if (process.env.NO_COLOR) return false;
  if (process.argv.includes('--no-color')) return false;
  return process.stdout.isTTY || process.env.FORCE_COLOR;
};

const clr = (color, text) => supportsColor() ? `${color}${text}${C.reset}` : text;
const bold = (text) => clr(C.bold, text);
const label = (text) => clr(C.cyan, text);
const value = (text) => clr(C.white, text);
const ok = (text) => clr(C.green, text);
const warn = (text) => clr(C.yellow, text);
const dim = (text) => clr(C.dim, text);
const section = (text) => clr(C.magenta, bold(`━━ ${text} ━━`));

// ─── Platform Helpers ───────────────────────────────────────────────────────
const platform = os.platform();
const isMac    = platform === 'darwin';
const isLinux  = platform === 'linux';
const isWin    = platform === 'win32';

// ─── CPU Info ───────────────────────────────────────────────────────────────
function getCpuInfo() {
  const cpus    = os.cpus();
  const model   = cpus[0]?.model || 'Unknown';
  const cores   = cpus.length;
  const speed   = cpus[0]?.speed || 0;

  // Calculate average CPU usage by sampling idle vs total ticks
  const ticks = cpus.reduce((acc, cpu) => {
    const t = cpu.times;
    return {
      idle:   acc.idle   + t.idle,
      total:  acc.total  + Object.values(t).reduce((a, b) => a + b, 0),
    };
  }, { idle: 0, total: 0 });

  const idlePct   = (ticks.idle / ticks.total * 100).toFixed(1);
  const usedPct   = (100 - parseFloat(idlePct)).toFixed(1);

  // Architecture
  const arch = os.arch();

  return { model, cores, speed, usedPct, idlePct, arch };
}

function printCpu() {
  const cpu = getCpuInfo();
  console.log(section('CPU'));
  console.log(`  ${label('Model')}:    ${value(cpu.model)}`);
  console.log(`  ${label('Cores')}:    ${value(cpu.cores)}`);
  console.log(`  ${label('Speed')}:    ${value(cpu.speed + ' MHz')}`);
  console.log(`  ${label('Arch')}:     ${value(cpu.arch)}`);
  console.log(`  ${label('Usage')}:    ${ok(cpu.usedPct + '%')}  ${dim(`(idle ${cpu.idlePct}%)`)}`);
}

// ─── Memory Info ────────────────────────────────────────────────────────────
function getMemInfo() {
  const total     = os.totalmem();
  const free      = os.freemem();
  const used      = total - free;
  const usedPct   = ((used / total) * 100).toFixed(1);
  const freePct   = ((free / total) * 100).toFixed(1);

  return { total, free, used, usedPct, freePct };
}

function fmtBytes(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(2)} ${units[i]}`;
}

function printMem() {
  const mem = getMemInfo();
  const pctBar = buildBar(parseFloat(mem.usedPct));

  console.log(section('Memory'));
  console.log(`  ${label('Total')}:    ${value(fmtBytes(mem.total))}`);
  console.log(`  ${label('Used')}:     ${value(fmtBytes(mem.used))}  ${warn(`(${mem.usedPct}%)`)}`);
  console.log(`  ${label('Free')}:     ${value(fmtBytes(mem.free))}  ${ok(`(${mem.freePct}%)`)}`);
  console.log(`  ${label('Bar')}:      ${pctBar}  ${warn(mem.usedPct)}%`);
}

function buildBar(pct, width = 20) {
  const filled = Math.round((pct / 100) * width);
  const empty  = width - filled;
  const color  = pct > 80 ? C.red : pct > 50 ? C.yellow : C.green;
  const bar    = supportsColor()
    ? `${color}${'█'.repeat(filled)}${C.dim}${'░'.repeat(empty)}${C.reset}`
    : `[${'#'.repeat(filled)}${'-'.repeat(empty)}]`;
  return bar;
}

// ─── Disk Info ──────────────────────────────────────────────────────────────
function getDiskInfo() {
  if (isWin) {
    try {
      const out = execSync('wmic logicaldisk get size,freespace,caption /format:csv', { encoding: 'utf8', timeout: 5000 });
      const lines = out.trim().split('\n').filter(l => l.trim());
      const drives = [];
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',');
        if (parts.length >= 4) {
          const caption = parts[1].trim();
          const free    = parseInt(parts[2]) || 0;
          const size    = parseInt(parts[3]) || 0;
          if (size > 0) drives.push({ mount: caption, free, total: size });
        }
      }
      return drives;
    } catch {
      return [];
    }
  }

  // macOS / Linux
  try {
    const out    = execSync('df -k 2>/dev/null | tail -n +2', { encoding: 'utf8', timeout: 5000 });
    const lines  = out.split('\n');
    const drives = [];
    const seen   = new Set();

    for (const line of lines) {
      if (!line.trim()) continue;
      const parts = line.trim().split(/\s+/);
      if (parts.length < 6) continue;

      const mount = parts[parts.length - 1];
      if (!mount || seen.has(mount)) continue;
      seen.add(mount);

      // Skip pseudo filesystems
      if (mount === 'devfs' || mount === 'none' || mount === 'dev' ||
          mount.startsWith('/System') || mount.startsWith('/dev') ||
          mount.startsWith('/net')) continue;

      if (isMac) {
        // macOS df: Filesystem 512-blocks Used Available Capacity iused ifree %iused Mounted
        const kblocks = parseInt(parts[1]) || 0;
        const usedK    = parseInt(parts[2]) || 0;
        const availK   = parseInt(parts[3]) || 0;
        const total    = kblocks * 512;
        const used     = usedK * 512;
        const free     = availK * 512;
        if (total === 0) continue;
        drives.push({ mount, total, used, free });
      } else {
        // Linux df: Filesystem 1K-blocks Used Available Use% Mounted
        const total = parseInt(parts[1]) * 1024;
        const used  = parseInt(parts[2]) * 1024;
        const free  = parseInt(parts[3]) * 1024;
        if (total === 0) continue;
        drives.push({ mount, total, used, free });
      }
    }

    return drives;
  } catch {
    return [];
  }
}

function printDisk() {
  const drives = getDiskInfo();
  console.log(section('Disk'));
  if (drives.length === 0) {
    console.log(`  ${dim('(unable to read disk info)')}`);
    return;
  }
  for (const d of drives) {
    const usedPct = d.total > 0 ? ((d.total - d.free) / d.total * 100).toFixed(1) : '0.0';
    const bar      = buildBar(parseFloat(usedPct));
    const mount    = d.mount || '/';
    console.log(`  ${label('Mount')}:    ${value(mount)}`);
    console.log(`  ${label('Total')}:    ${value(fmtBytes(d.total))}`);
    console.log(`  ${label('Used')}:     ${value(fmtBytes(d.total - d.free))}  ${warn(`(${usedPct}%)`)}`);
    console.log(`  ${label('Free')}:     ${value(fmtBytes(d.free))}`);
    console.log(`  ${label('Bar')}:      ${bar}`);
    console.log();
  }
}

// ─── Network Info ────────────────────────────────────────────────────────────
function getNetInfo() {
  const interfaces = os.networkInterfaces();
  const result = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs || addrs.length === 0) continue;
    for (const addr of addrs) {
      if (addr.internal) continue; // skip loopback
      result.push({
        iface:   name,
        family:  addr.family,
        address: addr.address,
        mac:     addr.mac,
      });
    }
  }
  return result;
}

function printNet() {
  const nets = getNetInfo();
  console.log(section('Network'));
  if (nets.length === 0) {
    console.log(`  ${dim('(no external interfaces found)')}`);
    return;
  }
  for (const n of nets) {
    console.log(`  ${label('Interface')}: ${value(n.iface)}`);
    console.log(`  ${label('Address')}:  ${value(n.address)}`);
    console.log(`  ${label('MAC')}:      ${value(n.mac)}`);
    console.log(`  ${label('Family')}:   ${value(n.family)}`);
    console.log();
  }
}

// ─── OS Info ─────────────────────────────────────────────────────────────────
function getOsInfo() {
  const hostname = os.hostname();
  const platform = os.platform();
  const release  = os.release();
  const arch     = os.arch();
  const uptime   = os.uptime();

  let osName = platform;
  if (isMac)    osName = 'macOS';
  if (isLinux)  osName = 'Linux';
  if (isWin)    osName = 'Windows';

  const loadAvg = os.loadavg();
  const totalCPUs = os.cpus().length;

  return { hostname, osName, release, arch, uptime, loadAvg, totalCPUs };
}

function fmtUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0) parts.push(`${s}s`);
  return parts.join(' ') || '0s';
}

function printAll() {
  const osInfo = getOsInfo();
  console.log(clr(C.bold, `\n  🔧  System Information  (${osInfo.osName} ${osInfo.release} / ${osInfo.arch})\n`));
  printCpu();
  console.log();
  printMem();
  console.log();
  printDisk();
  printNet();
  console.log(section('System'));
  console.log(`  ${label('Hostname')}: ${value(osInfo.hostname)}`);
  console.log(`  ${label('Platform')}: ${value(osInfo.osName)}`);
  console.log(`  ${label('Release')}:  ${value(osInfo.release)}`);
  console.log(`  ${label('Arch')}:     ${value(osInfo.arch)}`);
  console.log(`  ${label('Uptime')}:   ${value(fmtUptime(osInfo.uptime))}`);
  console.log(`  ${label('Load Avg')}: ${value(osInfo.loadAvg.map(n => n.toFixed(2)).join(', '))}`);
  console.log(`  ${label('CPUs')}:     ${value(osInfo.totalCPUs)}`);
  console.log(`  ${label('Platform')}: ${value(platform)}`);
  console.log();
}

// ─── JSON Output ──────────────────────────────────────────────────────────────
function printJson(args) {
  const nets = getNetInfo();
  const drives = getDiskInfo();

  const info = {
    hostname: os.hostname(),
    platform,
    os: getOsInfo(),
    cpu: getCpuInfo(),
    memory: getMemInfo(),
    disk: drives.map(d => ({
      mount:     d.mount,
      total:     d.total,
      used:      d.total - d.free,
      free:      d.free,
      usedPct:   d.total > 0 ? parseFloat(((d.total - d.free) / d.total * 100).toFixed(1)) : 0,
    })),
    network: nets,
  };

  console.log(JSON.stringify(info, null, 2));
}

// ─── Help ────────────────────────────────────────────────────────────────────
function printHelp() {
  console.log(`
${bold('@mazhu/sysinfo')} - Cross-platform system information CLI

${bold('Usage:')}
  sysinfo [command] [options]

${bold('Commands:')}
  cpu    Show CPU information
  mem    Show memory information
  disk   Show disk/storage information
  net    Show network information
  all    Show all system information (default)
  json   Output all information as JSON
  help   Show this help message

${bold('Options:')}
  --no-color   Disable colored output
  --help, -h   Show this help message
  --version, -v  Show version

${bold('Examples:')}
  sysinfo         # show all info
  sysinfo cpu     # show CPU only
  sysinfo json    # output as JSON
  sysinfo --no-color   # no colors
`);
}

// ─── Main ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);

function getVersion() {
  try {
    return require('./package.json').version;
  } catch {
    return '1.0.0';
  }
}

const cmd = args[0];

(async () => {
  if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
  } else if (cmd === '--version' || cmd === '-v') {
    console.log(`@mazhu/sysinfo v${getVersion()}`);
  } else if (cmd === 'cpu') {
    printCpu();
  } else if (cmd === 'mem') {
    printMem();
  } else if (cmd === 'disk') {
    printDisk();
  } else if (cmd === 'net') {
    printNet();
  } else if (cmd === 'json') {
    printJson(args);
  } else if (cmd === 'all' || !cmd) {
    printAll();
  } else {
    console.error(`Unknown command: ${cmd}`);
    console.error(`Run 'sysinfo help' for usage.`);
    process.exit(1);
  }
})();
