// Everything on the Downloads tab comes from this list.
// To add a download: add one object here and put its files in public/downloads/.
// The list page (/downloads) and the detail page (/downloads/<slug>) are built from it.

export const downloads = [
  {
    slug: "clawd-reminder",
    title: "Clawd Reminder",
    version: "1.3.0",
    released: "December 2026",
    status: "Version 1.3, tell me what breaks",
    platforms: "Windows and Linux",
    price: "Free, no sign-up",
    license: "MIT licence",

    // Short text for the card on /downloads and the top of the detail page.
    summary:
      "A small desk companion for people who run several Claude Code sessions at once. Clawd, a pixel crab, watches your sessions and shows at a glance which one needs you, which are working, and which have finished.",

    // One line for the "Also shipped" row on /projects.
    blurb: "a free desk companion for Claude Code users (unofficial fan project)",

    // The big picture beside the entry on /downloads.
    // animated: true draws Clawd live with the app's own code (components/ClawdStage.jsx);
    // the picture is then only what shows if that cannot run.
    feature: {
      animated: true,
      src: "/ClawdReminderScreenshots/PattingHead.png",
      width: 967,
      height: 1136,
      alt: "Clawd, a pixel crab, with his eyes closed and a heart above him.",
    },

    // Kept visible on the card and at the top of the detail page.
    disclaimer:
      "This is an unofficial fan project. It is not made by, endorsed by or affiliated with Anthropic. \"Claude\" and Clawd belong to Anthropic.",

    intro: [
      "It is free and it runs entirely on your own computer. It never runs Claude by itself unless you switch on a feature that says so. It does add a short note to the start of each session (see \"What it adds to a session\" below).",
    ],

    // Built from the app's commit a344a5d, into public/downloads/clawd-reminder/.
    // The app's own updater reads version.json in that folder and downloads the zip,
    // so three things must always agree: the zip file, the sha256 here, and the
    // sha256 in version.json. Put a new zip up before version.json points at it.
    files: [
      {
        label: "Download the zip",
        file: "/downloads/clawd-reminder/clawd-reminder-1.3.0.zip",
        name: "clawd-reminder-1.3.0.zip",
        size: "742 KB",
        sha256: "237dc3d8458d7edd9415543f23f344754400481edcafff324436fbe9650e59b5",
        note: "Windows and Linux",
      },
      {
        label: "Download the tar.gz",
        file: "/downloads/clawd-reminder/clawd-reminder-1.3.0.tar.gz",
        name: "clawd-reminder-1.3.0.tar.gz",
        size: "720 KB",
        sha256: "85e46e3bd374a156bb8caf3c463d5e734216fb0010b06c3b4b814f2a385e18c7",
        note: "The same files, for Linux if you prefer",
      },
    ],
    filesNote:
      "Both hold the same files. Windows users want the zip.",

    screenshots: [
      {
        src: "/ClawdReminderScreenshots/PattingHead.png",
        width: 967,
        height: 1136,
        alt: "Clawd on the dashboard with his eyes closed and a heart above him, under the name of a finished session.",
        caption: "Clawd on the dashboard, being patted for a finished session.",
      },
      {
        src: "/ClawdReminderScreenshots/helpers.png",
        width: 280,
        height: 292,
        pixelated: true,
        alt: "Clawd in a red hat conducting eleven tiny Clawds at his feet: some read, some type, two run in wheels, one cooks. A small sign says 11.",
        caption: "Clawd on the Windows desktop: two sessions working, with eleven helpers between them, each doing what that helper is doing. The projects are made up.",
      },
      {
        src: "/ClawdReminderScreenshots/house.png",
        wide: true,
        width: 1280,
        height: 720,
        alt: "A pixel-art house at night with snow on the roof, and a lit tree and a brass telescope on the terrace. Clawd, in a red hat, is by the sofa; eleven tiny Clawds read, type, search, cook and run in wheels around the house, and a counter on the wall says 11.",
        caption: "His house in December, for a spare screen or a screen saver, with eleven helpers at work in it. The projects are made up.",
      },
    ],

    whatYouGet: [
      { name: "A hub", text: "a small Python program on your computer that your Claude Code sessions report to." },
      { name: "A dashboard", text: "Clawd, a list of your sessions grouped by what they need, where each project was left, and a jar for ideas to come back to." },
      { name: "Clawd in a terminal", text: "the same crab and two or three lines of status, for a spare terminal tab." },
      { name: "Clawd on the desktop (Windows and Linux)", text: "a small transparent Clawd that sits on your desktop and reacts as sessions work, finish or need you." },
      { name: "A Clawd with things to do", text: "When it is quiet he potters: coffee (tea after 5 PM), a book, a guitar, knitting, a yo-yo, fishing, painting, a puzzle cube, a hula hoop, a barbell, a row of dominoes, a jack-in-the-box, a magic trick that works on the second try, the sky through a telescope after 7 PM, explaining something to a rubber duck, and more, in a shuffled order so the same few do not keep coming round. Between them he fidgets. While a session works he acts out what it is doing. Two minutes after a session finishes, the green glow goes on saying \"done\" and he goes back to pottering." },
      { name: "His helpers", text: "When a session has helpers (subagents) at work, each one is a tiny Clawd at the feet of the Windows desktop Clawd, doing what that helper is doing: a book for reading, a laptop for writing, a wheel for a command. A small sign has the true number. In his house they spread out to where the work is done, and one that is waiting has a bath." },
      { name: "A house, for a screen you are not using", text: "\"Scene view\" in the dashboard's Settings (and the screen saver on Windows) shows where he lives. In winter there is snow on the roof, and in December a tree with a parcel for each project you worked on that month." },
      { name: "A guide", text: "\"Guide\" at the top of the dashboard says what every face, colour and list means." },
    ],

    requirements: [
      "Python 3.9 or newer (on Windows, from python.org; set-up offers to open the page if it is missing). Nothing else is installed: the hub, the hooks and the terminal Clawd use only Python's standard library.",
      "Claude Code.",
      "Windows or Linux. (macOS probably works for everything except the desktop Clawd, and has not been tried.)",
    ],

    // From the README's "Set it up".
    setup: [
      {
        title: "Unpack it",
        text: "Unpack the download on the computer where you use Claude Code. You get a folder called ClawdReminder. Keep it somewhere it can stay. On Windows: right-click the zip and choose Extract All.",
      },
      {
        title: "Run the set-up",
        lines: [
          { name: "Windows", text: "double-click \"Set up Clawd Reminder.cmd\" in that folder. Windows may warn that the file came from the internet; it is a short text file, and you can read it in Notepad first." },
          { name: "Linux", text: "run ./setup.sh in that folder." },
        ],
        after:
          "It is seven short steps: connect Claude Code, pick any extras, start the hub, start it at login, put Clawd on the desktop, see that it all works, and open the dashboard. Each step says what it will change before it changes it, and you can say no to any of them.",
      },
      {
        title: "Start a new Claude Code session",
        text: "The page introduces Clawd the first time you open it, lets you choose how he looks, and waits with you for that first session. It says so within a second or two.",
      },
    ],
    setupNote:
      "To see the steps without doing any of them:",
    setupNoteCode: "python tools/setup_wizard.py --dry-run",

    optional: [
      {
        title: "Extras, and when something seems wrong",
        code: "python tools/setup_wizard.py --extras\npython tools/setup_wizard.py --check",
        after:
          "Set-up can be run again at any time, and is safe to. The first line goes straight to the extras: questions, the weather, a phone, a morning line and the Inkwell. The second looks at each part and says what to do about anything that is wrong.",
      },
      {
        title: "By hand, if you prefer",
        code: "python tools/install.py\npython bridge/bridge.py",
        after:
          "Then open http://localhost:8787. The first command adds a hook to ~/.claude/settings.json so Claude Code tells the hub when a session starts, works, needs you or finishes. It keeps a copy of your settings as they were (settings.json.bak-before-clawd-reminder) and touches nothing else in the file. python tools/install.py --show prints what it would write without writing it. On Linux, use python3 in place of python.",
      },
      {
        title: "Clawd in a terminal",
        code: "python terminal/clawd.py",
        after: "q or Ctrl+C leaves. --demo walks through his moods without the hub.",
      },
      {
        title: "Clawd on the desktop (Linux)",
        code: "python3 tools/desktop_clawd.py",
        after:
          "A small see-through window, always on top, with the dashboard's own Clawd in it: the same drawing, so everything he does on the page he does here. Under him, one line says whose turn it is (\"my-project · needs you\").",
        points: [
          { text: "Click him to pat him. Drag him to move him. Scroll over him to change his size. Right-click for his menu: open the dashboard, size, always on top, put him away." },
          { name: "What it needs", text: "GTK 3 and WebKitGTK with their Python bindings, from your system's own packages. python3 tools/desktop_clawd.py --check says whether they are there, and gives the one line that installs them if not (on Debian and Ubuntu: sudo apt install python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1). The program itself downloads nothing." },
          { name: "Without installing anything", text: "python3 tools/desktop_clawd.py --window opens him in a plain small window of a Chromium-family browser. Not see-through and not on top, but it is him." },
          { name: "Wayland", text: "a Wayland desktop does not let a program place its own window or keep it on top. Where X11 programs can run too (XWayland, on most desktops), he starts as one, and both work. --wayland turns that off." },
          { name: "At login", text: "set-up offers to add ~/.config/autostart/clawd-reminder-desktop.desktop. --undo removes it." },
          { name: "Kept", text: "where he sits and his size, in data/desktop-clawd.json." },
          { text: "He has less of a menu than the Windows one: no art styles, sounds, profiles or screen saver. The hub must be running first." },
        ],
        warning:
          "This one has not been run on a real Linux desktop yet. The page it shows was checked in a browser; the window around it was written carefully and read through, and that is all. If it does not start, the message it prints is the thing to send me.",
      },
      {
        title: "Clawd on the desktop (Windows)",
        code: "avatar\\build.cmd\navatar\\build\\ClawdReminder.exe",
        after: "The first line builds him with the C# compiler that comes with Windows. Right-click him for his menu. Built again while he is running, he notices and comes back as the new one. If he sees a music player open, he asks once whether he may listen along, and puts his headphones on if you say yes. \"What it records\" says what he looks at to know.",
      },
    ],
    optionalNote:
      "The optional extras (a phone view, a usage pacer, the weather and more, all switched off) are covered in full in EXTRAS.md inside the download.",

    // Taken from the README's "What it records, and where". Keep it word for word:
    // when the README changes, copy the section again rather than editing this.
    records: {
      lead: "Nothing is sent anywhere unless you ask. Two buttons reach out, when you press them: Check for updates asks maroonraccoon.dev for one small file, and Radio plays YouTube in its own player, which YouTube sees like any other visit. The weather is an extra: switched on, it asks open-meteo.com once an hour, and set-up looks up the town you type there. Everything below is a plain file on your own computer, and deleting it does no harm.",
      groups: [
        {
          heading: "In the data folder, inside the ClawdReminder folder (made the first time the hub runs):",
          items: [
            { name: "sessions.json", text: "your sessions. For each: its project folder's name, the name the session goes by in Claude Code, which computer it is on, whether it is working, waiting or finished, Claude Code's own notice if there is one (\"Claude needs your permission to use Bash\"), and a few words on what it is doing: the name of a file being edited, or a command's own description (its first few words if it has none). For its helpers (subagents), how many are at work and what kind of thing each is doing (reading, writing, a command), with the id Claude Code gave it." },
            { name: "recap.json", text: "a log of the last 48 hours: the time, the project and the kind of each step (a prompt was sent, a file was edited, a command was run, a turn finished), with the same few words. It also holds where each session's transcript file is on this computer: the path, not the contents." },
            { name: "keepsakes.json", text: "what builds up over time. Notes that sessions leave (where a project stands, what was not checked, build-log lines, things worth knowing, corrections, headlines); your \"For later\" jar; your answers to the questions Clawd asks; how many times you have patted him; for each project, when it was first and last worked on, and which computer it was last on with its git branch and how many files were not committed and commits not pushed." },
            { name: "appreciation-log.jsonl and pending.json", text: "each pat: when, and which session it was for. pending.json holds a pat until that session has been told (see \"What it adds to a session\")." },
            { name: "suggestions.json", text: "ideas that sessions recorded for you, until you act on or dismiss them." },
            { name: "previous-version", text: "the program files the last update replaced, so they can be put back." },
            { name: "prefs.json", text: "Clawd's art style, and whether costumes, decorations, the glow and the ink spot are on." },
          ],
        },
        {
          heading: "Only if you switch on the extra that uses them:",
          items: [
            { name: "token.txt", text: "the key other devices must present (phone and other screens)." },
            { name: "usage.json and statusline-last.json", text: "your plan's usage percentages and reset times (usage pacer)." },
            { text: "Written recaps are kept in recap.json." },
            { name: "inkwell", text: "what sessions wrote in the Inkwell, one file for each entry." },
            { name: "config.json, in the ClawdReminder folder rather than in data", text: "which extras are on, and their settings (for the weather, your place rounded to about 10 km)." },
          ],
        },
        {
          heading: "Beside the hooks (hooks/queue.jsonl, hooks/down):",
          items: [
            { text: "what a hook could not deliver while the hub was not running, sent when it is back." },
          ],
        },
        {
          heading: "Elsewhere:",
          items: [
            { text: "The desktop Clawd keeps his own choices (where he sits, his size, his menu settings) in %APPDATA%\\ClawdReminder on Windows. On Linux he keeps where he sits and his size in data/desktop-clawd.json (with an empty desktop-clawd.json.lock beside it, so only one of him runs)." },
            { text: "Set-up adds up to two small files so things start at login: in your Startup folder on Windows, and in ~/.config/systemd/user and ~/.config/autostart on Linux. --undo removes them." },
            { text: "The dashboard keeps that screen's choices (text size, colours, sound on or off) in your browser." },
          ],
        },
      ],
      after: [
        "The desktop Clawd on Windows looks every five seconds at which programs are running and at the titles of open windows, only to notice a music player and whether Claude Code is the window in front. None of it is written down, and none of it leaves the computer.",
        "To count helpers, the hook looks in the folder where Claude Code keeps a session's own records on this computer: which helpers have a file there, when it was last written, and whether Claude Code has marked it finished. When a helper stops, it also searches that helper's file for the ids of commands still running, and with a Claude Code too old to mark them, it reads the end of the file to see whether it was a last word. Only the ids, the times and the kind of work are passed on, never the text.",
        "Your prompts and Claude's replies are not recorded. The one exception is the written recap, which is off unless you switch it on: it reads short excerpts of this computer's own session transcripts to write its summary.",
        "By default the hub answers only this computer. Letting a phone or another computer at home see it is a setting (\"lan\": true in config.json), and those devices must present a key.",
      ],
    },

    // Taken from the README's "What it adds to a session" and "What runs Claude".
    addsToSession: [
      "When a session starts, the hook adds a note of about 200 words to it. The note tells Claude that it may leave a line on where the project stands, what it did not check, and ideas worth your attention, and how to do so. That is where \"Where things stand\" and \"Not checked\" on the dashboard come from. If the project has earlier notes, the newest are added too, so the session knows where things were left; the whole is kept under 10,000 characters, which is the most Claude Code passes on. A session you resume is not told again; it gets a line or two at most.",
      "When you pat Clawd for a session, that session is told so with its next prompt, in one line.",
      "Those notes are part of the session's context, so they cost a little of your usage. To switch the start-of-session note off, put \"notes\": false, \"suggestions\": false, \"primer\": false in config.json and restart the hub. The dashboard still shows your sessions; those two lists stay empty.",
      "Nothing runs Claude by default. One feature does, if you switch it on: a written recap of the last few hours. It says so beside its button.",
    ],

    // From the README's "What is not done", in the first person.
    notDone: [
      "The optional extras have not been set up from scratch on anyone else's computer.",
      "It has run on my Windows PC, and on Linux without a desktop (the hub, the hooks with hand-made events, and the tests). Not yet tried: a real Claude Code session on Linux, macOS.",
      "The switches in the dashboard's Settings have not all been clicked since the layout changed.",
      "Set-up has been run from start to finish, and taken out again, in a clean Linux container and on a Windows PC under an empty profile. Nobody but me has yet done it on a computer of their own.",
      "New in 1.3: the helpers are counted from what Claude Code writes down, which it can change. Checked against real sessions on Windows with Claude Code 2.1.358; before about 2.1.308 it marks no helper as finished, and what is done instead has been tried on old records, not on a running old version. Helpers started by a workflow have not been watched. The Linux desktop Clawd gives their number in the line under him, and does not draw them.",
      "New in 1.2: the page set-up offers when Python is missing has not been seen on a PC without Python, and the New Year fireworks have only been seen with the date set by hand.",
      "The Linux desktop Clawd (new in 1.1) has not been run on a real Linux desktop; see its section above.",
      "The fidgets, the newest things to do and the second takes while working are drawn in the Pixel style only (the default). They have been checked as still pictures (the newest also as a short recording), and the order he does things in by a simulated twenty minutes; nobody has yet watched them all on a real desktop. The terminal Clawd has none of them.",
    ],

    // From the README's "Update it".
    update: {
      lead: "About in the dashboard has a Check for updates button. It asks maroonraccoon.dev which version is the newest, only when you press it, and sends nothing about your computer.",
      before: "To update, in the ClawdReminder folder:",
      code: "python tools/update.py",
      after: [
        "It says what is new and asks before changing anything. It downloads the release over HTTPS, checks it against its published checksum, and replaces the program's files. Your notes and settings (data, config.json) are not touched, and the files it replaced are kept in data/previous-version. Then it offers to restart the hub, and on Windows to build the desktop Clawd again.",
        "Or do it by hand: download the new zip, unzip it, copy what is inside its ClawdReminder folder over the one you have, and run python tools/hub.py restart (and avatar\\build.cmd on Windows).",
        "Coming from 1.1 or 1.0, the old version cannot restart the hub for you: after updating, log out and in once.",
      ],
    },

    remove: {
      code: "python tools/setup_wizard.py --undo",
      after: "Then delete the folder.",
    },
  },
];

export function getDownload(slug) {
  return downloads.find((d) => d.slug === slug);
}
