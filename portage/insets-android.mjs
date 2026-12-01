// Fort Énigma — marges système Android (à lancer après « npx cap add android »).
//
// Depuis targetSdk 35, Android affiche les applis en bord à bord : le contenu passe
// sous la barre d'état et sous la barre de navigation (les trois pictos du bas).
// La WebView Android ne transmet PAS ces marges au CSS : env(safe-area-inset-bottom)
// y vaut 0, alors qu'il fonctionne dans le navigateur. Les boutons du jeu se
// retrouvent donc sous les pictos du bas.
//
// Ce script réécrit MainActivity.java (régénéré à chaque « cap add android ») pour :
//   1. appliquer les marges système en rembourrage de la vue racine ;
//   2. teinter ces marges selon le moment de la journée, aux mêmes heures que le jeu
//      (timePhase() dans index.html), pour qu'elles prolongent la scène au lieu de
//      trancher avec elle. Les teintes restent sombres : les pictos du système sont
//      en clair, et l'ensemble doit rester lisible.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url));
const appId = JSON.parse(readFileSync(join(ici, "capacitor.config.json"), "utf8")).appId;
const fichier = join(ici, "android", "app", "src", "main", "java", ...appId.split("."), "MainActivity.java");

if (!existsSync(fichier)) {
  console.error(`MainActivity.java introuvable (${fichier}) : lancez d'abord npx cap add android.`);
  process.exit(1);
}
if (readFileSync(fichier, "utf8").includes("setOnApplyWindowInsetsListener")) {
  console.log("marges système : déjà appliquées.");
  process.exit(0);
}

writeFileSync(fichier, `package ${appId};

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Calendar;

/**
 * Fort Énigma — activité principale.
 *
 * Android affiche l'appli en bord à bord (obligatoire depuis targetSdk 35) et la
 * WebView ne transmet pas les marges système au CSS : env(safe-area-inset-*) y vaut 0.
 * On applique donc ces marges en rembourrage de la vue racine, et on les teinte selon
 * le moment de la journée pour qu'elles prolongent la scène du jeu.
 *
 * Fichier produit par portage/insets-android.mjs : toute modification manuelle est
 * écrasée au prochain « npx cap add android ».
 */
public class MainActivity extends BridgeActivity {

    /** Teintes des marges, aux mêmes heures que timePhase() dans index.html.
     *  Toutes sombres : les pictos du système restent en clair par-dessus. */
    private static int fondDuMoment() {
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (h >= 6 && h < 9) return 0xFF141C26;   // petit matin : bleu froid
        if (h >= 9 && h < 12) return 0xFF121A22;  // matin
        if (h >= 12 && h < 18) return 0xFF141821; // après-midi
        if (h >= 18 && h < 21) return 0xFF1A1424; // soir : violet
        return 0xFF0B0E15;                        // nuit
    }

    private View racine;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        racine = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(racine, (vue, fenetre) -> {
            Insets marges = fenetre.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            // Ne reposer les marges que si elles ont change : setPadding relance une mise
            // en page, qui rappelle ce listener. Sans ce garde-fou, la WebView se remesure
            // en boucle et l'image bat.
            if (vue.getPaddingLeft() != marges.left || vue.getPaddingTop() != marges.top
                || vue.getPaddingRight() != marges.right || vue.getPaddingBottom() != marges.bottom) {
                vue.setPadding(marges.left, marges.top, marges.right, marges.bottom);
            }
            return WindowInsetsCompat.CONSUMED;
        });

        habiller();
        ViewCompat.requestApplyInsets(racine);
    }

    /** L'appli peut rester ouverte d'une phase à l'autre : on reteinte au retour. */
    @Override
    public void onResume() {
        super.onResume();
        habiller();
    }

    private void habiller() {
        int fond = fondDuMoment();
        Window fenetre = getWindow();

        fenetre.setBackgroundDrawable(new ColorDrawable(fond));
        if (racine != null) racine.setBackgroundColor(fond);

        // Android 14 et antérieurs : les barres ont leur propre couleur, blanche par
        // défaut avec un thème clair. Android 15+ les rend transparentes et ignore
        // ces appels : c'est alors le fond ci-dessus qui se voit, déjà sombre.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            fenetre.setStatusBarColor(fond);
            fenetre.setNavigationBarColor(fond);
        }

        // Pictos du système en clair, puisque le fond est sombre en permanence.
        WindowInsetsControllerCompat pictos = WindowCompat.getInsetsController(fenetre, fenetre.getDecorView());
        if (pictos != null) {
            pictos.setAppearanceLightStatusBars(false);
            pictos.setAppearanceLightNavigationBars(false);
        }
    }
}
`);
console.log("marges système : MainActivity.java mis à jour (marges teintées selon l'heure, pictos clairs).");
