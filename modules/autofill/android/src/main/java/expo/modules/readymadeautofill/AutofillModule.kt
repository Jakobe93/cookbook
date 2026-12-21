package expo.modules.readymadeautofill

import android.os.Build
import android.view.autofill.AutofillManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Tells Android's autofill (Google Password Manager, Samsung Pass, etc.) that a sign-in
// form was submitted, so it offers to save the email and password. React Native swaps
// screens without finishing the activity, so Android never decides this on its own.
class AutofillModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReadyMadeAutofill")

    Function("commit") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        appContext.currentActivity?.getSystemService(AutofillManager::class.java)?.commit()
      }
    }
  }
}
