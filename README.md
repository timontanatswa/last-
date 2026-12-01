# Good Luck Exam Card & Edit Portal

## Live Links (GitHub Pages)

- **General front page:** `https://timontanatswa.github.io/bes-/`
- **Separate edit portal:** `https://timontanatswa.github.io/bes-/p/q1dzlL4A5wI1QvEIupCfHQ/`

*(For any other GitHub repository, replace `timontanatswa` and `bes-` with your `<username>` and `<repo>`.)*

## First-Time Portal Setup on GitHub Pages

1. Push this repository to GitHub (`main` branch).
2. In GitHub **Settings → Pages**, set **Source** to **Deploy from a branch** → `main` / `/ (root)`.
3. Create a fine-grained GitHub Personal Access Token:
   - **GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
   - **Repository access:** Only select repositories → pick `bes-`
   - **Repository permissions → Contents:** **Read and write**
4. Open your portal link (`https://timontanatswa.github.io/bes-/p/q1dzlL4A5wI1QvEIupCfHQ/`), paste the token into **GitHub Repository Connection**, and click **Connect & Load**.
   - Edits save directly to `src/data.json` and uploaded images save to `src/images/`.
   - GitHub Pages republishes the front page automatically within ~30–60 seconds.

## Running Locally (Optional)

```powershell
npm start
```

- Front page: `http://localhost:3000/`
- Local portal: `http://localhost:3000/p/q1dzlL4A5wI1QvEIupCfHQ/`
