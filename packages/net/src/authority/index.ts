/** Server-safe entry: the shared authority core, without any client or platform code. */
export {
  SessionHost,
  toResultMessage,
  type AuthorityMode,
  type Delivery,
  type HostedMember,
  type SessionHostOptions,
} from './session-host.js';
export { TokenBucket } from '../rate-limit.js';
