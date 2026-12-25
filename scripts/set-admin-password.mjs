/**
 * Sets the CMS password: `npm run admin:password`.
 * Only a scrypt hash is stored, in .env.local for this computer and in the
 * Vercel project for the live site. The password itself is never written down.
 */
import { spawnSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "ADMIN_PASSWORD_HASH";
const localOnly = process.argv.includes("--local");

function askHidden(question) {
  if (!process.stdin.isTTY) {
    console.error("Run this in a terminal window, so you can type the password.");
    process.exit(1);
  }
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

const password = (await askHidden("New CMS password (12 characters or more): ")).normalize("NFKC");
if ([...password].length < 12) {
  console.error("That's shorter than 12 characters. Nothing was changed.");
  process.exit(1);
}
if ((await askHidden("Type it again: ")).normalize("NFKC") !== password) {
  console.error("The two didn't match. Nothing was changed.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = `scrypt:${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;

const file = path.join(root, ".env.local");
const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith(`${NAME}=`)) : [];
writeFileSync(file, [...lines, `${NAME}=${hash}`, ""].join("\n"));
console.log("Saved for this computer in .env.local.");
if (localOnly) process.exit(0);

// shell:true lets Windows find vercel.cmd. Nothing typed by you goes into the command line.
const vercel = (args, input) =>
  spawnSync(`npx --yes vercel ${args}`, { cwd: root, shell: true, input, stdio: [input ? "pipe" : "inherit", "pipe", "pipe"], encoding: "utf8" });

console.log("Saving for the live site. This takes a moment.");
const added = vercel(`env add ${NAME} production --force`, hash);
if (added.status !== 0) {
  console.error(`Vercel didn't accept it:\n${added.stderr || added.stdout}\nSign in with "npx vercel login", then run this again.`);
  process.exit(1);
}
console.log("Redeploying, because Vercel only reads new settings on a fresh deployment.");
const redeployed = vercel("redeploy mehboob-alam.vercel.app --environment production --no-wait");
if (redeployed.status !== 0) {
  console.error(`The password is saved, but the redeploy didn't start:\n${redeployed.stderr || redeployed.stdout}\nOpen the project on vercel.com and choose Redeploy.`);
  process.exit(1);
}
console.log("Done. In about two minutes you can sign in at https://mehboobalam.vercel.app/admin");
