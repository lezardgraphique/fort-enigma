// Fort Énigma — marges système Android (à lancer après « npx cap add android »).
//
// Depuis targetSdk 35, Android affiche les applis en bord à bord : le contenu passe
// sous la barre d'état et sous la barre de navigation (les trois pictos du bas).
// La WebView Android ne transmet PAS ces marges au CSS : env(safe-area-inset-bottom)
// y vaut 0, alors qu'il fonctionne dans le navigateur. Les boutons du jeu se
// retrouvent donc sous les pictos du bas.
//
// Ce script réécrit MainActivity.java (régénéré à chaque « cap add android ») pour
// appliquer les marges système en rembourrage de la vue racine. Le jeu retrouve
// ainsi la zone utile, sans rien changer à son CSS.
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

// Couleur de fond du jeu, pour que les bandes réservées aux barres système
// ne tranchent pas avec la scène (même valeur que le manifeste web).
const FOND = "0xFF0F121A";

writeFileSync(fichier, `package ${appId};

import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.View;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Fort Énigma — activité principale.
 *
 * Android affiche l'appli en bord à bord (obligatoire depuis targetSdk 35) et la
 * WebView ne transmet pas les marges système au CSS : env(safe-area-inset-*) y vaut 0.
 * On applique donc ces marges en rembourrage de la vue racine, pour que l'interface
 * du jeu ne passe plus sous la barre d'état ni sous la barre de navigation.
 *
 * Fichier produit par portage/insets-android.mjs : toute modification manuelle est
 * écrasée au prochain « npx cap add android ».
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setBackgroundDrawable(new ColorDrawable((int) ${FOND}));

        View racine = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(racine, (vue, fenetre) -> {
            Insets marges = fenetre.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            vue.setPadding(marges.left, marges.top, marges.right, marges.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(racine);
    }
}
`);
console.log("marges système : MainActivity.java mis à jour (barres d'état et de navigation).");
