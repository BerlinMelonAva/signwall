import fs from 'fs';
import path from 'path';

// Read Hardhat deployments output for contract address & ABI
// Expect backend deployments under ../../SignWall/backend/deployments

const ROOT = path.resolve(process.cwd(), '..');
const BACKEND_DEPLOYMENTS = path.join(ROOT, 'backend', 'deployments');
const FRONTEND_ABI_DIR = path.join(process.cwd(), 'src', 'abi');

if (!fs.existsSync(FRONTEND_ABI_DIR)) {
  fs.mkdirSync(FRONTEND_ABI_DIR, { recursive: true });
}

function writeTS(modulePath, exportName, obj) {
  const content = `export const ${exportName} = ${JSON.stringify(obj, null, 2)} as const;\n`;
  fs.writeFileSync(modulePath, content, 'utf-8');
}

const addresses = {};
let abi = undefined;

if (fs.existsSync(BACKEND_DEPLOYMENTS)) {
  const networks = fs.readdirSync(BACKEND_DEPLOYMENTS);
  for (const net of networks) {
    const p = path.join(BACKEND_DEPLOYMENTS, net, 'SignWall.json');
    if (fs.existsSync(p)) {
      const j = JSON.parse(fs.readFileSync(p, 'utf-8'));
      addresses[j.chainId?.toString?.() ?? net] = {
        chainId: j.chainId ?? undefined,
        chainName: net,
        address: j.address ?? j.receipt?.contractAddress ?? '0x0000000000000000000000000000000000000000',
      };

      // Ensure 31337 mapping exists for localhost or when chainId is 31337
      const addr = j.address ?? j.receipt?.contractAddress ?? '0x0000000000000000000000000000000000000000';
      if (net === 'localhost' || j.chainId === 31337) {
        if (!addresses['31337']) {
          addresses['31337'] = {
            chainId: 31337,
            chainName: net,
            address: addr,
          };
        }
      }
      abi = j.abi;
    }
  }
}

writeTS(path.join(FRONTEND_ABI_DIR, 'SignWallAddresses.ts'), 'SignWallAddresses', addresses);
if (abi) {
  writeTS(path.join(FRONTEND_ABI_DIR, 'SignWallABI.ts'), 'SignWallABI', { abi });
}

console.log('ABI & addresses generated in src/abi');


