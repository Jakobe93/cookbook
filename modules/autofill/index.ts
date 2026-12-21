import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ commit(): void }>('ReadyMadeAutofill');

/** Ask Android to offer saving the email and password just submitted. No-op elsewhere. */
export function commitAutofill() {
  try {
    native?.commit();
  } catch {
    // Saving a password is a nicety; never block sign-in on it.
  }
}
