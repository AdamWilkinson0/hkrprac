import type { AssessmentDef } from '../../types';
import auth from './auth.py?raw';
import authBase from './auth.base.py?raw';
import sessionStore from './session_store.py?raw';
import config from './config.py?raw';
import configBase from './config.base.py?raw';

const assessment: AssessmentDef = {
  id: '10-auth-sessions',
  number: 10,
  title: 'PR #77: User Login & Sessions',
  difficulty: 'Medium',
  timeLimitMin: 45,
  topics: ['Security', 'Authentication', 'Python', 'System design'],
  kind: 'pr',
  description: `## Pull Request #77: Add registration, login and server-side sessions

**Author:** @backend-jo · **Base:** \`main\` ← **Head:** \`feature/auth\`

> Adds email/password registration and login. On successful login we create a server-side session and return its token, which the web app stores in a cookie.
>
> - Accounts lock after 5 failed attempts **in a row**.
> - Sessions should last **7 days**.
> - When a user changes their password, all their **other sessions should be logged out** (follow-up PR will call \`revoke_all_for_user\`).
> - The service will be deployed to **3 instances behind a load balancer** next sprint.

### Your task
Review the PR with a security mindset, but don't ignore regular bugs. Comment on each problem you find and propose a fix.`,
  files: [
    { name: 'auth.py', base: authBase, content: auth },
    { name: 'session_store.py', base: '', content: sessionStore },
    { name: 'config.py', base: configBase, content: config },
  ],
  issues: [
    {
      id: 'auth-md5',
      file: 'auth.py',
      anchor: 'return hashlib.md5((SECRET_KEY + password).encode()).hexdigest()',
      category: 'Security',
      severity: 'critical',
      title: 'Passwords hashed with fast, unsalted MD5',
      explanation: 'MD5 is fast to brute-force with GPUs, and a single global "pepper" with no per-user salt means identical passwords produce identical hashes, so rainbow tables work across all users.',
      fix: 'Use a slow, salted password hash: `bcrypt`, `argon2-cffi`, or `hashlib.scrypt`/`pbkdf2_hmac` with a random per-user salt.',
    },
    {
      id: 'auth-enumeration',
      file: 'auth.py',
      anchor: 'raise AuthError("no account found for that email")',
      category: 'Security',
      severity: 'major',
      title: 'Different errors reveal which emails are registered',
      explanation: '"No account" vs "incorrect password" lets attackers enumerate users (and the early return also creates a timing difference).',
      fix: 'Return a single generic "invalid email or password" message and do equivalent work (hash a dummy password) when the user doesn\'t exist.',
    },
    {
      id: 'auth-timing',
      file: 'auth.py',
      anchor: 'if self._hash(password) != user.password_hash:',
      category: 'Security',
      severity: 'minor',
      title: 'Non-constant-time hash comparison',
      explanation: '`!=` on strings can short-circuit, which leaks timing information.',
      fix: 'Use `hmac.compare_digest(...)` (or the verify function of bcrypt/argon2).',
    },
    {
      id: 'auth-attempts-never-reset',
      file: 'auth.py',
      anchor: 'return self.sessions.create(user.user_id)',
      category: 'Correctness',
      severity: 'major',
      title: 'Failed-attempt counter is never reset on success',
      explanation: 'Lockout should be after 5 failures in a row. The counter only grows, so any user eventually locks themselves out permanently. Locking by account also lets attackers lock out any user (DoS).',
      fix: 'Reset `failed_attempts = 0` on successful login; prefer time-based lockout/backoff plus IP rate limiting over permanent locks.',
    },
    {
      id: 'auth-email-normalize',
      file: 'auth.py',
      anchor: 'if email in self.users:',
      category: 'Edge case',
      severity: 'minor',
      title: 'Emails are not normalised',
      explanation: '`Alice@x.com` and `alice@x.com` can register as two accounts, and login is case-sensitive.',
      fix: 'Normalise with `email.strip().lower()` on register and login.',
    },
    {
      id: 'auth-change-password-sessions',
      file: 'auth.py',
      anchor: 'user.password_hash = self._hash(new_password)',
      category: 'Security',
      severity: 'minor',
      title: 'Changing password doesn\'t revoke other sessions or validate the new password',
      explanation: 'A stolen session survives a password change, and the new password skips the length check used in register.',
      fix: 'Validate the new password with the same policy, and call `sessions.revoke_all_for_user(user.user_id)` (keeping the current session).',
    },
    {
      id: 'sess-weak-token',
      file: 'session_store.py',
      anchor: 'return "".join(random.choice(alphabet) for _ in range(16))',
      category: 'Security',
      severity: 'critical',
      title: 'Session tokens generated with non-cryptographic `random`',
      explanation: '`random` (Mersenne Twister) is predictable. An attacker who observes enough tokens can predict future ones and hijack sessions. The token is also fairly short.',
      fix: '`secrets.token_urlsafe(32)`.',
    },
    {
      id: 'sess-no-expiry',
      file: 'session_store.py',
      anchor: 'return session["user_id"]',
      category: 'Security',
      severity: 'major',
      title: 'Session TTL is never enforced',
      explanation: '`created_at` is stored but never checked, so sessions live forever (and the dict grows forever).',
      fix: 'If `time.time() - session["created_at"] > SESSION_TTL_SECONDS`, delete it and return None; periodically purge expired sessions.',
    },
    {
      id: 'sess-mutate-dict',
      file: 'session_store.py',
      anchor: 'del self._sessions[token]',
      category: 'Correctness',
      severity: 'major',
      title: 'Deleting from a dict while iterating raises RuntimeError',
      explanation: '`revoke_all_for_user` raises "dictionary changed size during iteration" as soon as it deletes a session.',
      fix: 'Iterate over a snapshot: `for token, session in list(self._sessions.items()):` or rebuild the dict.',
    },
    {
      id: 'sess-in-memory',
      file: 'session_store.py',
      anchor: 'self._sessions: dict[str, dict] = {}',
      category: 'Design',
      severity: 'major',
      title: 'In-memory sessions break behind a load balancer',
      explanation: 'With 3 instances, a session created on instance A is unknown to B and C, so users get randomly logged out. Restarts also log everyone out. No locking for threaded servers either.',
      fix: 'Store sessions in a shared store such as Redis (with native TTL), or a DB table, or use signed stateless tokens with a revocation list.',
    },
    {
      id: 'cfg-hardcoded-secret',
      file: 'config.py',
      anchor: 'SECRET_KEY = "s3cr3t-k3y-change-me"',
      category: 'Security',
      severity: 'critical',
      title: 'Secret key hard-coded in source control',
      explanation: 'Anyone with repo access (or a leaked repo) has the key, and it is the same in every environment.',
      fix: 'Load from the environment or a secrets manager and fail fast if missing: `SECRET_KEY = os.environ["SECRET_KEY"]`.',
    },
    {
      id: 'cfg-debug-default',
      file: 'config.py',
      anchor: 'DEBUG = os.environ.get("DEBUG", "true").lower() == "true"',
      category: 'Security',
      severity: 'major',
      title: 'DEBUG now defaults to true',
      explanation: 'The PR flipped the default from "false" to "true". Any environment that forgets to set DEBUG (e.g. production) runs in debug mode, exposing stack traces and interactive debuggers.',
      fix: 'Revert the default to `"false"` (secure by default).',
    },
  ],
  redHerrings: [
    '`revoke` correctly uses `pop(token, None)`.',
    'The 8-character minimum password length is a reasonable baseline (NIST recommends ≥ 8).',
  ],
};

export default assessment;
