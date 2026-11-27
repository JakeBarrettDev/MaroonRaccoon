// Everything on the Downloads tab comes from this list.
// To add a download: add one object here and put its files in public/downloads/.
// The list page (/downloads) and the detail page (/downloads/<slug>) are built from it.

export const downloads = [
  {
    slug: "clawd-reminder",
    title: "Clawd Reminder",
    version: "1.0",
    released: "November 2026",
    status: "First release, tell me what breaks",
    platforms: "Windows and Linux",
    price: "Free, no sign-up",
    license: "MIT licence",

    // Short text for the card on /downloads and on /projects.
    summary:
      "A small desk companion for people who run several Claude Code sessions at once. Clawd, a pixel crab, watches your sessions and shows at a glance which one needs you, which are working, and which have finished.",

    // Kept visible on the card and at the top of the detail page.
    disclaimer:
      "This is an unofficial fan project. It is not made by, endorsed by or affiliated with Anthropic. \"Claude\" and Clawd belong to Anthropic.",

    intro: [
      "It is free and it runs entirely on your own computer. It never runs Claude by itself unless you switch on a feature that says so. It does add a short note to the start of each session (see \"What it adds to a session\" below).",
    ],

    files: [
      {
        label: "Download for Windows",
        file: "/downloads/clawd-reminder-1.0-windows.zip",
        name: "clawd-reminder-1.0-windows.zip",
        size: "623 KB",
        sha256: "b7880ed4cd9acbf747a0ac9dc092065d6bfb4e039f94c9b4a2a1dc41a346736a",
      },
      {
        label: "Download for Linux",
        file: "/downloads/clawd-reminder-1.0-linux.tar.gz",
        name: "clawd-reminder-1.0-linux.tar.gz",
        size: "606 KB",
        sha256: "ba5143ce7a2e2c28b2603a9928e6109bf7bef0e06d06c664ae3762c723a24465",
      },
    ],
    filesNote:
      "Both hold the same files. The only difference is the line endings, so each one behaves on its own system.",

    screenshots: [
      {
        src: "/ClawdReminderScreenshots/PattingHead.png",
        width: 1543,
        height: 1783,
        alt: "Clawd on the dashboard with his eyes closed and a heart above him, under the name of a finished session.",
        caption: "Clawd on the dashboard, being patted for a finished session.",
      },
      {
        src: "/ClawdReminderScreenshots/desktopClawd.png",
        width: 300,
        height: 301,
        pixelated: true,
        alt: "A small Clawd sitting on the Windows desktop, with a tick and an hourglass beside him.",
        caption: "Clawd on the desktop (Windows only): one session finished, one still working.",
      },
    ],

    whatYouGet: [
      { name: "A hub", text: "a small Python program on your computer that your Claude Code sessions report to." },
      { name: "A dashboard", text: "Clawd, a list of your sessions grouped by what they need, where each project was left, and a jar for ideas to come back to." },
      { name: "Clawd in a terminal", text: "the same crab and two or three lines of status, for a spare terminal tab." },
      { name: "Clawd on the desktop (Windows only)", text: "a small transparent Clawd that sits on your desktop and reacts as sessions work, finish or need you." },
    ],

    requirements: [
      "Python 3.9 or newer. Nothing else is installed: the hub, the hooks and the terminal Clawd use only Python's standard library.",
      "Claude Code.",
      "Windows or Linux. (macOS probably works for everything except the desktop Clawd, and has not been tried.)",
    ],

    setup: [
      {
        title: "Unpack it",
        text: "Unpack the download on the computer where you use Claude Code. You get a folder called ClawdReminder. Keep it somewhere it can stay.",
      },
      {
        title: "Install the hook and start the hub",
        text: "In that folder, run:",
        code: "python tools/install.py\npython bridge/bridge.py",
        after: "On Linux, use python3 in place of python.",
      },
      {
        title: "Open the dashboard",
        text: "Open http://localhost:8787 and start a new Claude Code session. It appears on the page within a second or two.",
      },
    ],
    setupNote:
      "The first command adds a hook to ~/.claude/settings.json so Claude Code tells the hub when a session starts, works, needs you or finishes. It keeps a copy of your settings as they were (settings.json.bak-before-clawd-reminder) and touches nothing else in the file. python tools/install.py --show prints what it would write without writing it.",

    optional: [
      {
        title: "Clawd in a terminal",
        code: "python terminal/clawd.py",
        after: "q or Ctrl+C leaves. --demo walks through his moods without the hub.",
      },
      {
        title: "Clawd on the desktop (Windows)",
        code: "avatar\\build.cmd\navatar\\build\\ClawdReminder.exe",
        after: "The first line builds him with the C# compiler that comes with Windows. Right-click him for his menu.",
      },
    ],
    optionalNote:
      "Starting the hub at login, and the optional extras (a phone view, a usage pacer, the weather and more, all switched off), are covered in README.md and EXTRAS.md inside the download.",

    // Taken from the README's "What it records, and where". Keep it word for word.
    records: {
      lead: "Everything stays in the data folder inside the ClawdReminder folder. Nothing is sent anywhere.",
      items: [
        "For each session: its project folder's name, the name the session goes by in Claude Code, whether it is working, waiting or finished, and a few words on what it is doing: the name of a file being edited, or a command's own description (its first few words if it has none).",
        "Claude Code's own notices, such as \"Claude needs your permission to use Bash\".",
        "For the project's folder, if it is a git checkout: the branch, how many files are not committed and how many commits are not pushed.",
        "A tally per project: prompts, edits, commands, and which files were edited.",
        "Notes that sessions choose to leave about where a project stands.",
        "What you type into the dashboard yourself.",
      ],
      after: [
        "Your prompts and Claude's replies are not sent to the hub. The one exception is the written recap, which is off unless you switch it on: it reads short excerpts of this computer's own session transcripts to write its summary.",
        "By default the hub answers only this computer. Letting a phone or another computer at home see it is a setting (\"lan\": true in config.json), and those devices must present a key.",
      ],
    },

    // Taken from the README's "What it adds to a session" and "What runs Claude".
    addsToSession: [
      "When a session starts, the hook adds a note of about 300 words to it. The note tells Claude that it may leave a line on where the project stands, what it did not check, and ideas worth your attention, and how to do so. If the project has earlier notes, the newest are added too, so the session knows where things were left.",
      "That note is part of the session's context, so it costs a little of your usage each session. To switch it off, put \"notes\": false, \"suggestions\": false, \"primer\": false in config.json and restart the hub. The dashboard still shows your sessions; those two lists stay empty.",
      "Nothing runs Claude by default. One feature does, if you switch it on: a written recap of the last few hours. It says so beside its button.",
    ],

    notDone: [
      "It has run on my Windows PC and on one Linux server (the hub, the hooks with hand-made events, and the tests).",
      "Not yet tried: a fresh Windows PC, a real Claude Code session on Linux, macOS.",
      "The optional extras have not been set up from scratch on anyone else's computer.",
    ],

    remove: {
      code: "python tools/install.py --remove",
      after: "Then delete the folder.",
    },
  },
];

export function getDownload(slug) {
  return downloads.find((d) => d.slug === slug);
}
