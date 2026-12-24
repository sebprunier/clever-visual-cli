# Application page

The page of one application lays out what clever-tools tells you about it, one tab per command, with the commands that act on it. Every tab shows its `clever` commands with the real identifiers; a click on a command copies it.

You open it from the [organisation home](/guide/organisation-home) (a click on a name), from the list beside the page, or from the [command palette](/guide/palette) (`⌘K` / `Ctrl+K`), which lists the applications of every organisation.

| Tab                       | clever-tools              |
| ------------------------- | ------------------------- |
| **Overview**              | `clever status`           |
| **Logs**                  | `clever logs`             |
| **Activity**              | `clever activity`         |
| **Domains**               | `clever domain`           |
| **Variables**             | `clever env`              |
| **Exposed configuration** | `clever published-config` |
| **Dependencies**          | `clever service`          |
| **Danger zone**           | `clever delete`           |

Inside each tab, the command carries `--app <app_id>`. TCP redirections, metrics and network groups stay with the Console: the **Open in the Console ↗** link of the overview takes you there. On a narrow window the tabs scroll sideways.

## Title {#title}

The header gives the runtime logo, the name of the application, its state icon and its two main actions, **Restart** and **Stop**; while a deployment is queued or running, **Cancel deployment** comes first. The pencil right after the name renames the application (see [Actions](#actions)). The small **?** beside it opens the section of this documentation about the tab you are on.

The state icon combines the state of the application with its last deployment:

| Icon                             | Meaning                                                 |
| -------------------------------- | ------------------------------------------------------- |
| Play sign                        | Running                                                 |
| Outlined play sign               | Starting                                                |
| Two play signs                   | Running, a deployment is in progress                    |
| Warning triangle and a play sign | Running, the last deployment failed                     |
| Warning triangle                 | Stopped, the last deployment failed                     |
| Square                           | Stopped                                                 |
| Red square                       | Stopped by Clever Cloud (moderation or payment default) |

Its tooltip spells out the state, the runtime and the zone. When the last deployment failed or is in progress, the icon is a link: it opens [the logs of that deployment](#deployment-logs), so a failure tells you why in one click.

On the right:

- **Restart** opens the restart dialog (`clever restart`). On a stopped application the button reads **Start** and does the same.
- **Stop**, outlined in red, opens the stop dialog (`clever stop`). It is not shown on a stopped application.

Both are described under [Actions](#actions).

An archived application keeps a band under its name, "Archived: hidden from the lists and the palette.", with **Unarchive** (see [Danger zone](#danger-zone)).

### Tags {#tags}

The tags of the application sit under its name ("No tag" when it has none). The pencil after them (**Add tags** or **Edit tags**) opens a dialog, "Tags of &lt;name&gt;":

- the current tags, each with × to remove it (↺ brings it back before you apply);
- **New tag**, with the tags already used in the organisation as suggestions, and **Add**;
- the number of API calls the change takes, and the `clever tags` commands that do the same, ready to copy:

```sh
clever tags add <app_id> env:prod
clever tags remove <app_id> env:dev
```

::: warning Experimental commands
`clever tags` came with clever-tools 5.6 and is experimental: run `clever features enable tags` once before using it.
:::

**Apply** runs them; the notification says how many changes were applied and offers **Undo**. A tag has no space, none of `/`, `?`, `#` or `%`, is not `.` or `..`, and has 100 characters at most. Clever Cloud imposes no convention; `key:value` tags such as `project:shop` and `env:prod` are what the grouping of the home page reads.

## The list beside the page {#list}

On the left, the list you came from: names only, with the same filter, grouping, order and collapsed groups as the [organisation home](/guide/organisation-home). Each name carries its state icon.

- **← List** goes back to the home page with this filter and grouping; the number beside it counts what the list shows.
- **Filter…** and **Group by…** take the same expressions as the home page ([filters](/reference/filters), [grouping](/reference/grouping)). The filter lives in the URL; the grouping and the collapsed groups are those of the home page, so changing them here changes them there too.
- A click on a group title collapses or expands it.
- Another application opens on the same tab: from the logs of one application to the logs of the next, from its variables to the next one's.
- `Alt+↑` / `Alt+↓` (`⌥↑` / `⌥↓` on a Mac) move to the previous or next application of the list, on the same tab. They do nothing while the cursor is in a text field.
- When the current application is not in the list, the column says "This resource is not in this list." and offers **Clear the filter**.
- **«** folds the column to a thin strip, **»** brings it back. The choice is remembered in this browser.

## Overview {#overview}

![The overview of an application](/screenshots/app-overview.png)

The overview is arranged by use: a band with where the application stands, then what moves or can be changed, and aside the facts you only read or copy.

### The band

- **State**: the state icon and its sentence, as in the title.
- **Instances**: the running instances by size (`2 × XS`), the others by state (starting, deploying, stopping…), "building" while a dedicated build instance works, "none running" otherwise.
- **Last deployment**: when, its state, who or what started it, and **its logs**, a link to [the logs of that deployment](#deployment-logs).
- **Cost (excl. tax)**: **Show the cost** loads the costs of the organisation, as the **Costs** menu of the home page does; then it reads "yesterday: … · 30 d: …", the consumption the Clever Cloud billing computed for this application. It needs billing rights on the organisation. Once loaded, the costs stay in this browser and complete themselves quietly next time.
- **Primary domain**: the primary domain as a link; without one, the first custom domain, or else the default one.

### What moves or can be changed

- **Scaling** (`clever status --app <app_id>`): the instances (minimum → maximum, and the maximum allowed), the size (minimum → maximum, with the CPUs and memory of the smallest), and the **Dedicated build** size, or "no". **Edit** opens the scale dialog.
- **Options** (`clever config --app <app_id>`): sticky sessions, zero-downtime deployment, forced HTTPS, and cancelling the running deployment on push, as greyed checkboxes. **Edit** opens the "Application options" dialog, which shows the `clever config update` command.
- **Domains** (`clever domain --app <app_id>`): the first five domains, the primary one on top, then the default `app-….cleverapps.io` domain apart. Hover a domain for **make primary** and **remove**; **Add** opens the dialog to add one; **See all** opens the [Domains](#domains) tab when there are more.
- **Recent activity** (`clever activity --app <app_id>`): the last five deployments with their state, action, author or cause, and commit. A deployment in progress is highlighted, with a **Logs** link and **Cancel**. **See all →** opens the [Activity](#activity) tab.

### Facts

- **Runtime**: type and version, zone, lifecycle, creation date.
- **Deployment**: where the code comes from, then the commit and the number of deployments.
  - A **GitHub**-linked application shows its repository (a link), the **GitHub branch** it deploys and "Deploys on every push to this branch on GitHub."; the commit links to GitHub. The pencil after the branch opens "GitHub branch", a choice among the branches of the repository (see [Actions](#actions)). The change deploys nothing by itself: the next deployment takes the new branch, on a push to it or a restart, which the notification offers.
  - An application deployed to **Clever Cloud's git** shows "git (Clever Cloud)", the branch it deploys (usually `master`) and the commands that deploy it: `git remote add clever <url>`, then `git push clever HEAD:<branch>`.
  - An FTP or SFTP application shows its method only.
- **Identifiers**: the application id and its owner id, each copied in one click, the [SSH](#ssh) command, and **Open in the Console ↗**.

### SSH {#ssh}

The page cannot open an SSH session: that needs your machine, your key and the `ssh` client. The **Identifiers** card shows the command, `clever ssh --app <app_id>`, ready to copy. **Instances, prepare a command…** below it opens a dialog:

- With several running instances, one command per instance, with its number, size and state. It uses `--instance <number>`, or `--instance <id>` for a build instance and while a deployment briefly runs two instances under one number.
- **Prepare a command**: type a command and the dialog builds `clever ssh --app <app_id> --instance any --app-home -c '<command>'`. Nothing runs from the page: copied to your terminal, it runs the command from the application folder. A Docker application has no `--app-home`: the command runs in the container's `WORKDIR`.
- How many SSH keys your account has, their names on hover. With none, the dialog says SSH needs one and shows `clever ssh-keys add my-key ~/.ssh/id_ed25519.pub`.

With no running instance, the dialog says to start the application first. "Copy the SSH command" in the palette copies the interactive session's command.

## Logs {#logs}

![The live logs of an application, with the instances that wrote them](/screenshots/app-logs.png)

The Logs tab streams the logs of the application live. The switch at the top picks what you read; the choice is remembered in this browser.

| Kind            | What it shows                                                                    | clever-tools                                   |
| --------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Application** | what the application writes, coloured by severity                                | `clever logs --app <app_id> --since 15m`       |
| **Access**      | the HTTP requests it answered: status, method, path, duration, size, client      | `clever accesslogs --app <app_id> --since 15m` |
| **Both**        | both kinds interleaved by date, each line labelled, the requests on a light tint | no single command: the two above together      |

The colours an application writes in its lines (ANSI codes, as a terminal shows them: a red `[error]`, a green "Successfully deployed") are shown too, in shades of the theme so they stay readable. The filter ignores them: `[error]` finds a coloured `[error]`.

The toolbar:

- the command for what is shown, copied in one click;
- the state of the stream: connecting…, live, paused, stopped or error (with the reconnections the client made). The log server sometimes leaves an opening unanswered: a stream not open after 10 seconds is opened again over the same window, "No answer from the log server, trying again". After 3 attempts, it says the log server did not answer, and **Restart** tries again;
- the number of lines, and how many the filter keeps; then "earlier lines…" while the past of the window is read, or "since 9:41 AM" when the lines kept do not reach back to its start (see below);
- **Instances (4)**, first on the second row, which shows or hides the [instances](#instances) beside the lines: an eye while they show, a struck-out eye while they are hidden. It reads "Instances (1 of 4)" while some are ticked;
- the replay window: **now**, **last 15 minutes** (the default), **last hour**, **last 6 hours**, **last 24 hours**. Changing it reopens the stream, and the `--since` of the command follows. Any window but the default goes into the address (`?since=24h`), so a reload or a shared link keeps it;
- **Filter lines…**, which keeps the lines that contain your text, as you type;
- **Follow**, ticked by default, which keeps the view at the newest line;
- pause and resume; stop, then **Restart** to reopen the stream with the chosen window; clear.

The view keeps the newest 2,000 application lines and 5,000 access lines.

The log server sends the past of a window at about 333 lines a second, oldest first, so a replay of a busy day would scroll by for minutes. The view reads it the other way round. It goes live from a few seconds ago, so the newest lines show at once; until the first ones come, a loader says it is connecting to the log server or loading the lines. Then it reads the rest of the window backwards, newest first, a slice at a time, each put above the lines already there: nothing scrolls. It stops once the view is full or the window is read. When the most lines kept are reached first, the counter gives the time of the oldest one ("2,000 lines · since 9:41 AM"): on a busy application, "last 24 hours" may cover the last hour only. The command beside it, `clever logs --since 24h`, replays the whole window, oldest first, as a terminal does.

### Instances {#instances}

On the left of the lines, the instances that were alive during the replay window, as the Console lists them. With **last 15 minutes**, that is usually the running instance only. Just after a redeployment, the previous instance, the build instance and the new one are all there. With **now**, the list holds the instances alive when the tab opens. Above the list, the panel says what it covers ("Alive in the last 15 minutes"). When the last 24 hours hold more instances, it says how many ("2 more in the last 24 hours"), and **Widen to 24 hours** switches the window, as the toolbar does. A deployment of a few hours ago is out of a 15-minute window. The panel is open by default; **Instances** in the toolbar hides it, and your choice is remembered in this browser. In a narrow window, it sits above the lines.

The instances are grouped by the deployment that created them, the newest first. Each group gives:

- the number of the deployment, a link to [its logs](#deployment-logs);
- its state, how long ago it ran and its commit.

Each instance gives:

- a box and its colour;
- its name, then its number (`#0`) or **build**;
- how many of the lines in view it wrote; an instance with 0 lines is listed too;
- its state: up, deploying, stopping, or "deleted at 3:50:50 PM";
- in its tooltip, its id, its flavor and its creation date.

By default nothing is ticked, and every line shows. Ticking instances keeps their lines only, at once and without reconnecting: the lines already received stay. The text filter applies on top, and the counter says how many lines are kept ("1,446 / 2,000 lines"). **Show all** clears the selection. The selection goes into the address with the window (`?since=24h&instances=<id>,<id>`), so a reload or a shared link keeps both. An instance no longer in the window is dropped from it: the window is relative, and a link opened the next day covers another 24 hours.

When two instances or more wrote in the view, each line gets a bar in the colour of its instance, and the tooltip of its service gives the instance's name and number. The selection applies to the access logs too: each request names the instance that served it.

The list is read again every 30 seconds while the stream is live, and as soon as a line comes from an instance it lacks: a redeployment adds its deployment and its instances, and the previous instance turns deleted. An instance the API no longer knows shows by the start of its id, "unknown to the API".

The panel gives the command for the same list:

```sh
clever instances --app <app_id> --since 15m
```

::: info
`clever logs` has no instance option: the command of the toolbar follows every instance, whatever is ticked.
:::

### Logs of one deployment {#deployment-logs}

![The logs of one deployment, with its banner](/screenshots/app-deployment-logs.png)

The Logs tab can also show one deployment only: why it failed, or a restart as it happens. The URL then carries `?deployment=<deployment_id>`, so the page can be bookmarked or shared. You get there from:

- the **Logs** button of every deployment in the [Activity](#activity) tab;
- the state icon of the [title](#title), when the last deployment failed or is in progress;
- **its logs**, after the last deployment in the band of the [overview](#overview);
- on the [organisation home](/guide/organisation-home), the state and activity cells of a failed deployment or of one in progress, and **its logs** in the "To watch" card;
- a restart from this page or from the palette, which opens the logs of the deployment it started, as `clever restart` streams them.

A banner sits above the lines:

- "Logs of deployment #&lt;number&gt;" (until the number is known, "Logs of the deployment of &lt;date&gt;");
- its state: queued, in progress, task in progress, succeeded, failed or cancelled;
- its action, date, cause and author;
- "followed until it ends" while it is queued or running: the state is read again every few seconds, and when the deployment ends, the state icons of the title and of the list follow;
- **Cancel deployment** while it is queued or running, the dialog of `clever cancel-deploy`; once cancelled, you stay on its logs, which then read "cancelled";
- **Back to the live logs**, which leaves the deployment for the live logs of the application.

The lines are the application logs of that deployment only (access logs have no deployment filter), from one minute before it started. A queued deployment has no lines yet: the view says "The deployment is queued: its lines will show as soon as it starts.", and they come in on their own once it leaves the queue. A deployment that ended without ever starting says "This deployment never left the queue: it has no lines."

The command is the clever-tools one for the same lines:

```sh
clever logs --app <app_id> --deployment-id <deployment_id> --since 2026-10-17T15:29:35Z
```

`--since` is needed: without it, clever-tools streams from now on. The kind switch and the replay window are not offered here; the filter, **Follow**, pause and clear work as for the live logs. The [instances](#instances) are those of the deployment, its build instance included (`clever instances --app <app_id> --deployment-id <deployment_id>`).

## Activity {#activity}

![The Activity tab with its Logs buttons](/screenshots/app-activity.png)

The Activity tab lists the 30 most recent deployments (`clever activity --app <app_id>`), newest first: date and number, state, action (deployment, stop, scale up, scale down, replacement, cancellation), commit, author, cause and number of instances. **Refresh** reads them again.

- **Logs**, on every deployment, opens [the logs of that deployment](#deployment-logs), from its start.
- **Cancel**, on a deployment in progress, opens the "Cancel the running deployment" dialog, with `clever cancel-deploy --app <app_id>`. Once it is cancelled, you are back on this tab.

## Domains {#domains}

The Domains tab lists every domain of the application (`clever domain --app <app_id>`), for the applications that have more than the overview shows: the primary one first with its **primary** badge, the others in alphabetical order, the default `app-….cleverapps.io` domain apart under "Default domain".

- From six domains on, **Filter the domains…** narrows the list as you type.
- **Add a domain** opens the dialog (`clever domain add <domain> --app <app_id>`); a domain can carry a path, as `app.example.com/path`.
- Hover a domain for **make primary** (`clever domain favourite set`) and **remove** (`clever domain rm`).

## Variables {#variables}

![The environment variables of an application, values hidden](/screenshots/app-variables.png)

The Variables tab shows the environment variables of the application (`clever env --app <app_id>`). Values stay hidden behind bullets until you ask for them.

- **Show values** / **Hide values** reveals or hides them all.
- **Copy**, on each variable, copies its value, hidden or not.
- **Copy as .env** copies the whole list to the clipboard as a `.env` file, as `clever env` prints it: one `NAME="value"` per line. **Import** and `clever env import` read it back unchanged.
- **Add a variable** and **Edit**, on each variable, open "Set a variable" (`clever env set <NAME> <value> --app <app_id>`). A name has letters, digits and `_` only, and does not start with a digit.
- **Delete** opens "Delete a variable" (`clever env rm <NAME> --app <app_id>`).
- **Import** opens "Import variables": paste a `.env` content; existing variables are kept unless you tick "Replace every existing variable" (`clever env import --app <app_id> < .env`).
- **Refresh** reads them again.

Below, each linked add-on and linked application has its own folded section ("Linked add-on: …", "Linked application: …") with the variables it exposes to this one, to read and copy. They change on the add-on, or in the [Exposed configuration](#exposed-configuration) tab of the other application.

::: info Variables apply at the next deployment
Clever Cloud does not redeploy an application when its own variables change: they apply at its next deployment. After a change made here, the tab says "These variables changed since the last deployment: they apply at the next one." with a **Restart…** button, until a deployment newer than the change shows up. The reminder is kept for this browser tab, a reload included.
:::

## Exposed configuration {#exposed-configuration}

The Exposed configuration tab lists the variables this application gives to the applications linked to it (`clever published-config --app <app_id>`), values hidden until asked for, with **Show the values**, **Copy** and **Copy as .env**. Below, **Applications that get them**: the applications linked to this one, each with its state, from the links the home page knows. An application that exposes nothing says so: linking to it brings no variable.

**Edit** turns the list into a draft, as for a [configuration provider](/guide/addons#configuration-providers): rename, change, add or strike out variables, or paste a `.env`. Under it, what changes and the equivalent command:

- one change: `clever published-config set <NAME> <value> --app <app_id>`, or `rm <NAME>`;
- several changes: one `clever published-config import --app <app_id>`, with the whole list in a here-document, since the interface writes the list in one go too. A `set` or `rm` per change would redeploy the linked applications each time.

::: warning A change applies at once
Unlike the application's own variables, which wait for its next deployment, a change here makes Clever Cloud redeploy at once every running application linked to this one. The editor names them before you apply, and lists the stopped ones apart, as they are not redeployed. While the links of the organisation are still being read, it says the list may miss some.
:::

**Apply** first checks that nobody changed the list since the editing started, then writes it. The notification offers to **Undo**, which writes the previous list back and so redeploys the running linked applications again.

## Dependencies {#dependencies}

The Dependencies tab shows what the application is linked to (`clever service --app <app_id>`). An application linked to an add-on or to another application gets their exposed variables; linking or unlinking applies at the next restart only.

- **Linked add-ons**: each with its provider and plan, its name opening the [add-on page](/guide/addons#page), and **unlink** (`clever service unlink-addon`). **Link…** opens "Link an add-on", listing the add-ons of the organisation not linked yet (`clever service link-addon <addon_id> --app <app_id>`).
- **Linked applications**: each with its state icon, its name opening its page, and **unlink** (`clever service unlink-app`). **Link…** opens "Link an application" (`clever service link-app <app_id> --app <app_id>`).
- **Applications depending on it**: the applications linked to this one, from the links the home page knows for this organisation, and a link to the [Exposed configuration](#exposed-configuration) tab: what they get from this one.

Both dialogs open on a search: type a part of the name, the provider or runtime, a tag or an id, several words to narrow it down (`redis prod`). `↑` and `↓` move in the list, `Enter` chooses, and `Enter` again links. Nothing is chosen at first, and typing again drops the choice. Once an application is chosen, "Link an application" says what it exposes ("api exposes 3 variables: …"), or that it exposes nothing.

After a link or an unlink, the notification reminds you to restart the application for its variables to change.

## Danger zone {#danger-zone}

The last tab ends the page as the Console ends the settings of an application, with two blocks, each with its command and its button:

- **Archive this application**: hidden from the lists and the palette, it can still be pushed and deployed. clever-tools has no command for it, so the block gives the `clever curl` call (`PUT …/applications/<app_id>` with `{"archived":true}`). Once archived, the block reads **Unarchive this application** and sends `{"archived":false}`. An archived application is left out of the home list, the list beside the pages and the palette; the filter `is:archived` lists it again, and its page stays reachable from there.
- **Delete this application**, in red (`clever delete --app <app_id>`): its deployment repository, its configuration and its domains go with it. The dialog lists what goes, says that the linked add-ons stay with their data, and asks you to type the name of the application: **Delete** stays disabled until it matches exactly. Once deleted, the notification says so and you are back on the organisation home; this browser forgets the application in its recent visits and its links, and the cost estimate is read again.

## Actions {#actions}

Every action opens a dialog with its fields and, under them, the "clever-tools equivalent": the `clever` command, updated live as you fill the form, ready to copy. **Cancel** or `Escape` closes the dialog; the actions that stop or remove something have a red button. On an application page, the palette lists them all under "Actions", each with its bare command.

| Dialog                                      | Opened from                                                                                                             | clever-tools                                                                                                                                |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Restart                                     | **Restart** / **Start** in the title, **Restart…** of the Variables reminder                                            | `clever restart --app <app_id>`, with `--commit <commit>` and `--without-cache` when chosen                                                 |
| Stop                                        | **Stop** in the title                                                                                                   | `clever stop --app <app_id>`                                                                                                                |
| Rename the application                      | the pencil after the name                                                                                               | `clever config set name <new name> --app <app_id>`                                                                                          |
| Cancel the running deployment               | **Cancel deployment** in the title and the logs of a deployment in progress, **Cancel** in Activity and Recent activity | `clever cancel-deploy --app <app_id>`                                                                                                       |
| Archive / Unarchive the application         | **Archive** / **Unarchive** in Danger zone, **Unarchive** in the band of an archived application                        | no clever-tools command: `clever curl -X PUT -H 'Content-Type: application/json' -d '{"archived":true}' …/applications/<app_id>`            |
| Delete the application                      | **Delete** in Danger zone                                                                                               | `clever delete --app <app_id>`                                                                                                              |
| Scale                                       | **Edit** on Scaling                                                                                                     | `clever scale --app <app_id> --min-instances … --max-instances … --min-flavor … --max-flavor …`, with `--build-flavor …` when it changes    |
| Application options                         | **Edit** on Options                                                                                                     | `clever config update --app <app_id>`, with `--enable-…` / `--disable-…` for each option changed                                            |
| GitHub branch                               | the pencil after the GitHub branch, on Deployment                                                                       | no clever-tools command: `clever curl -X PUT -H 'Content-Type: application/json' -d '{"branch":"<branch>"}' …/applications/<app_id>/branch` |
| Set a variable                              | **Add a variable**, **Edit** in Variables                                                                               | `clever env set <NAME> <value> --app <app_id>`                                                                                              |
| Delete a variable                           | **Delete** in Variables                                                                                                 | `clever env rm <NAME> --app <app_id>`                                                                                                       |
| Import variables                            | **Import** in Variables                                                                                                 | `clever env import --app <app_id> < .env`                                                                                                   |
| Add a domain                                | **Add** on Domains, **Add a domain**                                                                                    | `clever domain add <domain> --app <app_id>`                                                                                                 |
| Remove a domain                             | **remove** on a domain                                                                                                  | `clever domain rm <domain> --app <app_id>`                                                                                                  |
| Set the primary domain                      | **make primary** on a domain                                                                                            | `clever domain favourite set <domain> --app <app_id>`                                                                                       |
| Link an add-on / Unlink an add-on           | **Link…** / **unlink** in Dependencies                                                                                  | `clever service link-addon <addon_id> --app <app_id>` / `clever service unlink-addon …`                                                     |
| Link an application / Unlink an application | **Link…** / **unlink** in Dependencies                                                                                  | `clever service link-app <app_id> --app <app_id>` / `clever service unlink-app …`                                                           |

### Restart

"Starts a deployment with the latest commit, or a given one." The **Commit** field is optional (its placeholder names the commit last deployed; a commit id is 7 to 40 hexadecimal characters), and **Without build cache** builds without the build cache. Once the restart is sent, the notification says "Restart started (deployment_…)." and the Logs tab opens on [the deployment it started](#deployment-logs), followed until it ends, as `clever restart` streams its logs.

To restart several applications at once, select them on the [organisation home](/guide/organisation-home); the notification then offers **Follow the logs**, the [logs of several applications](/guide/logs), each on its new deployment.

### Stop

"Stops every instance of the application." The dialog asks you to confirm the action on the application by name, with **Stop the application**. You then land on the Activity tab, where the stop shows as a deployment.

### Scale

"Horizontal (instances) and vertical (size) bounds of the application": **Minimum instances**, **Maximum instances**, **Minimum size**, **Maximum size**, and **Dedicated build**, either "Disabled (build on the instance)" or the size of a separate instance that compiles the application, then stops. The minimum cannot exceed the maximum, for the instances as for the size.

### Application options

The four switches of `clever config update`: **Sticky sessions**, **Zero-downtime deployment**, **Forced HTTPS**, **Cancel the running deployment on push**. Only what you change goes into the command. Some apply from the next deployment only.

### Variables, domains and links

Setting, deleting or importing variables takes you to the [Variables](#variables) tab, with the reminder that they apply at the next deployment. Adding or removing a domain, or choosing the primary one, reloads the page where you are. Linking or unlinking takes you to [Dependencies](#dependencies); restart the application for its variables to change.
