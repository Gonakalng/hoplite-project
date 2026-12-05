// Reads a Twitch channel's chat anonymously over IRC; no account or key needed.
export function watchTwitchChat(
  login: string,
  onMessage: (text: string, at: number, user: string) => void,
  log: (msg: string) => void,
  signal: AbortSignal,
) {
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (signal.aborted) return;
    const ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
    socket = ws;
    ws.onopen = () => {
      ws.send("PASS SCHMOOPIIE");
      ws.send(`NICK justinfan${10000 + (Date.now() % 80000)}`);
      ws.send(`JOIN #${login}`);
      log("подключился к чату");
    };
    ws.onmessage = (event) => {
      for (const line of String(event.data).split("\r\n")) {
        if (line.startsWith("PING")) ws.send("PONG :tmi.twitch.tv");
        const match = /^:([^!\s]+)\S* PRIVMSG #\S+ :(.*)$/.exec(line);
        if (match) onMessage(match[2], Date.now(), match[1].toLowerCase());
      }
    };
    ws.onclose = () => {
      if (signal.aborted) return;
      log("чат отключился, переподключаюсь через 10 с");
      retry = setTimeout(connect, 10_000);
    };
    // A close event always follows; calling close() here would re-fire error
    // while the socket is still connecting and recurse forever.
    ws.onerror = () => {};
  };

  signal.addEventListener("abort", () => {
    if (retry) clearTimeout(retry);
    socket?.close();
  });
  connect();
}
