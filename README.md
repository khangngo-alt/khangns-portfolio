# My Portfolio

A plain HTML and CSS portfolio. Nothing to install and no build step.

## Preview

Run this in the project folder, then open <http://localhost:8000>:

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Refresh the browser after saving a change. Press Ctrl+C to stop.

## What to edit

Search the project for `EDIT:` to find each editable part.

| To change | Edit |
|---|---|
| Name, tagline, about, education, experience, skills, awards | `index.html` |
| The list of engineering projects | `projects.html` |
| The list of content creation projects | `content-creation.html` |
| The list of vibe-coded projects | `vibe-coded.html` |
| One project's page | Its file in `projects/`, `content-creation/` or `vibe-coded/` |
| Colours and fonts | The top of `css/style.css` |
| The interactive template (Beta in the menu) | `beta.html`; its colours and font are at the top of `css/beta.css` |

The header and footer are repeated in every page, so use your editor's find and replace across the whole folder for these:

- `<a href="#">Résumé</a>`: add `resume.pdf` to the main folder, then use `resume.pdf` in the pages in the main folder, and `../resume.pdf` in the project pages

Delete the line for any link you don't want.

## Images

Put your images in `images/`, then change the `src` in the page, for example `images/project.svg` to `images/robot-arm.jpg`. Update the `alt` text to describe the picture. Suggested shapes:

- Profile: square, about 800 x 800
- Projects: 4:3, about 1200 x 900
- Banners: wide, about 1600 x 600
- Logos: square, about 200 x 200

File names are case-sensitive on GitHub, so `Robot.JPG` and `robot.jpg` are different files.

## Add a project

1. Copy `projects/project-2.html` to a new name, such as `projects/robot-arm.html`, and edit it.
2. In `projects.html`, copy an `<article class="project-row">` block and point its link at the new page.
3. To feature it on the home page, do the same with a `card` block in `index.html`.

For a content creation or vibe-coded project, do the same in the `content-creation/` or `vibe-coded/` folder, and add its row to `content-creation.html` or `vibe-coded.html`.

## Publish with GitHub Pages

1. Create an empty repository on GitHub, without a README.
2. In this folder, run the following with your own username and repository name:

   ```
   git add .
   git commit -m "Add portfolio"
   git remote add origin https://github.com/USERNAME/REPO-NAME.git
   git push -u origin main
   ```

3. On GitHub, open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. The site appears at `https://USERNAME.github.io/REPO-NAME/` after a few minutes.
5. In `404.html`, change the home link from `/` to `/REPO-NAME/`. Skip this if your repository is named `USERNAME.github.io`.

Anything you publish is public, so check your résumé for a phone number or home address first.
