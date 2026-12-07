// How often a PING is sent, and how long without any data (not even a PONG)
// means the connection is dead; Twitch itself pings about every five minutes.
const PING_MS = 2 * 60_000;
const DEAD_MS = 5 * 60_000;

// Reads a Twitch channel's chat anonymously over IRC; no account or key needed.
export function watchTwitchChat(
  login: string,
  onMessage: (text: string, at: number, user: string) => void,
  log: (msg: string) => void,
  signal: AbortSignal,
) {
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let watchdog: ReturnType<typeof setInterval> | null = null;

  const reconnect = () => {
    if (watchdog) clearInterval(watchdog);
    watchdog = null;
    if (signal.aborted) return;
    log("чат отключился, переподключаюсь через 10 с");
    retry = setTimeout(connect, 10_000);
  };

  const connect = () => {
    if (signal.aborted) return;
    const ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
    socket = ws;
    let lastData = Date.now();
    let lastPing = lastData;
    ws.onopen = () => {
      ws.send("PASS SCHMOOPIIE");
      ws.send(`NICK justinfan${10000 + (Date.now() % 80000)}`);
      ws.send(`JOIN #${login}`);
      log("подключился к чату");
    };
    ws.onmessage = (event) => {
      lastData = Date.now();
      for (const line of String(event.data).split("\r\n")) {
        if (line.startsWith("PING")) ws.send("PONG :tmi.twitch.tv");
        const match = /^:([^!\s]+)\S* PRIVMSG #\S+ :(.*)$/.exec(line);
        if (match) onMessage(match[2], Date.now(), match[1].toLowerCase());
      }
    };
    ws.onclose = () => {
      if (signal.aborted) return;
      reconnect();
    };
    // A close event always follows; calling close() here would re-fire error
    // while the socket is still connecting and recurse forever.
    ws.onerror = () => {};

    // A connection that hangs without closing is never reported by the socket.
    if (watchdog) clearInterval(watchdog);
    watchdog = setInterval(() => {
      const now = Date.now();
      if (now - lastData > DEAD_MS) {
        log("чат молчит слишком долго, соединение мертво");
        // Late events of the abandoned socket must not reconnect a second time.
        ws.onopen = ws.onmessage = ws.onclose = null;
        try {
          ws.close();
        } catch {
          // Already gone.
        }
        reconnect();
      } else if (now - lastPing >= PING_MS && ws.readyState === WebSocket.OPEN) {
        lastPing = now;
        ws.send("PING :tmi.twitch.tv");
      }
    }, 30_000);
  };

  signal.addEventListener("abort", () => {
    if (retry) clearTimeout(retry);
    if (watchdog) clearInterval(watchdog);
    socket?.close();
  });
  connect();
}
