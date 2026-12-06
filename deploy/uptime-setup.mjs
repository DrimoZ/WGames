// Sets Uptime Kuma up once: its admin account, two monitors and the public status page the site reads on /status.
// Safe to run again: whatever already exists is left alone. Run by the `uptime-setup` service of docker-compose.prod.yml.
//
// Kuma has no settings file for this, only its web socket: this is what its own screens send.
import { createRequire } from "node:module";

// socket.io-client is installed next to where the script runs, not in the project.
const { io } = createRequire(`${process.cwd()}/`)("socket.io-client");

const URL = process.env.UPTIME_URL ?? "http://uptime:3001";
const USER = need("UPTIME_ADMIN_USER");
const PASSWORD = need("UPTIME_ADMIN_PASSWORD");
const SLUG = process.env.UPTIME_STATUS_SLUG ?? "wgames";
const MONITORS = [
    { name: "Site", url: process.env.UPTIME_SITE_URL ?? "http://web/" },
    { name: "API", url: process.env.UPTIME_API_URL ?? "http://api:8080/api/v1/games" },
];

function need(name) {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required.`);
    return value;
}

// Kuma can answer its health check a little before it takes web socket connections: keep trying for a minute.
const socket = io(URL, { transports: ["websocket"], reconnectionDelay: 2_000, reconnectionAttempts: 30 });
const call = (event, ...args) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event}: no answer`)), 15_000);
    socket.emit(event, ...args, (reply) => {
        clearTimeout(timer);
        reply?.ok === false ? reject(new Error(`${event}: ${reply.msg}`)) : resolve(reply);
    });
});

// Kuma pushes these two lists after a login.
let monitors = {};
let pages = {};
socket.on("monitorList", (list) => { monitors = list; });
socket.on("statusPageList", (list) => { pages = list; });

await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.io.once("reconnect_failed", () => reject(new Error("Uptime Kuma does not answer.")));
});

// Kuma registers its handlers a moment after the connection opens: a question asked at once is lost.
await new Promise((resolve) => setTimeout(resolve, 3000));

if (await call("needSetup").then((answer) => answer === true)) {
    await call("setup", USER, PASSWORD);
    console.log("Admin account created.");
}
await call("login", { username: USER, password: PASSWORD, token: "" });
await new Promise((resolve) => setTimeout(resolve, 1500)); // the lists arrive just after the login

const ids = [];
for (const { name, url } of MONITORS) {
    let id = Object.values(monitors).find((monitor) => monitor.name === name)?.id;
    if (!id) {
        ({ monitorID: id } = await call("add", {
            type: "http", name, url, method: "GET",
            interval: 60, retryInterval: 60, resendInterval: 0, maxretries: 1, timeout: 30,
            maxredirects: 10, accepted_statuscodes: ["200-299"],
            notificationIDList: {}, ignoreTls: false, upsideDown: false, expiryNotification: false,
            conditions: [], kafkaProducerBrokers: [], kafkaProducerSaslOptions: { mechanism: "None" },
            rabbitmqNodes: [],
        }));
        console.log(`Monitor "${name}" added.`);
    }
    ids.push(id);
}

if (!pages[SLUG] && !Object.values(pages).some((page) => page.slug === SLUG)) {
    await call("addStatusPage", "WGames", SLUG);
    console.log(`Status page "${SLUG}" created.`);
}
await call(
    "saveStatusPage",
    SLUG,
    {
        slug: SLUG, title: "WGames", description: "", icon: "/icon.svg", theme: "auto",
        autoRefreshInterval: 300, published: true, showTags: false, domainNameList: [],
        customCSS: "", footerText: "", showPoweredBy: false, showCertificateExpiry: false,
        analyticsId: null, analyticsScriptUrl: null, analyticsType: null,
    },
    "/icon.svg",
    [{ name: "WGames", monitorList: ids.map((id) => ({ id })) }],
);
console.log("Status page saved.");
socket.close();
