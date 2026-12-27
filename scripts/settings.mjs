/** Asking for a secret in the terminal and saving it, shared by the `npm run admin:*` commands. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function needTerminal(what) {
  if (process.stdin.isTTY) return;
  console.error(`Run this in a terminal window, so you can type ${what}.`);
  process.exit(1);
}

/** Shows a star for each character, so the secret never appears on screen. */
export function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    let typed = "";
    const { stdin } = process;
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(typed);
        }
        if (c === "\u0003") {
          process.stdout.write("\n");
          process.exit(1);
        }
        if (c === "\u007f" || c === "\b") {
          if (typed) process.stdout.write("\b \b");
          typed = [...typed].slice(0, -1).join("");
        } else if (c >= " ") {
          typed += c;
          process.stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

export function saveHere(values) {
  const file = path.join(root, ".env.local");
  const names = Object.keys(values);
  const kept = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l && !names.some((n) => l.startsWith(`${n}=`))) : [];
  writeFileSync(file, [...kept, ...names.map((n) => `${n}=${values[n]}`), ""].join("\n"));
  console.log("Saved for this computer in .env.local.");
}

// shell:true lets Windows find vercel.cmd. Nothing typed by you goes into the command line.
const vercel = (args, input) =>
  spawnSync(`npx --yes vercel ${args}`, { cwd: root, shell: true, input, stdio: [input ? "pipe" : "inherit", "pipe", "pipe"], encoding: "utf8" });

export function saveLive(values) {
  console.log("Saving for the live site. This takes a moment.");
  for (const [name, value] of Object.entries(values)) {
    const added = vercel(`env add ${name} --environment production --force`, value);
    if (added.status !== 0) {
      console.error(`Vercel didn't accept it:\n${added.stderr || added.stdout}\nSign in with "npx vercel login", then run this again.`);
      process.exit(1);
    }
  }
}

export function redeploy() {
  console.log("Redeploying, because Vercel only reads new settings on a fresh deployment.");
  const redeployed = vercel("redeploy mehboob-alam.vercel.app --environment production --no-wait");
  if (redeployed.status !== 0) {
    console.error(`It's saved, but the redeploy didn't start:\n${redeployed.stderr || redeployed.stdout}\nOpen the project on vercel.com and choose Redeploy.`);
    process.exit(1);
  }
}
