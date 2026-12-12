import os from 'node:os';
import path from 'node:path';

export const IS_WIN = process.platform === 'win32';
export const HOME = process.env.AGENT_AUTOFILL_HOME || path.join(os.homedir(), '.config', 'agent-autofill');
export const POLICY_PATH = process.env.AGENT_AUTOFILL_POLICY || path.join(HOME, 'policy.yaml');
export const RUN_DIR = path.join(HOME, 'run');
const safeProfile = (profileId) => String(profileId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'unknown';
// macOS/Linux: one socket per Chrome profile in run/. Windows: named pipes, because
// Node cannot listen on a filesystem Unix socket path there (EACCES).
export const socketFor = (profileId, runDir = RUN_DIR) => (IS_WIN
  ? `\\\\.\\pipe\\agent-autofill-bridge-${safeProfile(profileId)}`
  : path.join(runDir, `bridge-${safeProfile(profileId)}.sock`));
// Windows named pipes are not visible in a directory, so each host writes a small
// marker that connectedProfiles() can list.
export const markerFor = (profileId, runDir = RUN_DIR) => path.join(runDir, `bridge-${safeProfile(profileId)}.json`);
export const AUDIT_PATH = path.join(HOME, 'audit.log');
export const NATIVE_HOST_NAME = 'solutions.nyo.agent_autofill';
export const NATIVE_HOST_MANIFEST = path.join(HOME, 'native-host.json');
