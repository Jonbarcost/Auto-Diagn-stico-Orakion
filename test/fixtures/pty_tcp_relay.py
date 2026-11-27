# Cria um pseudo-terminal e o liga a um socket TCP: permite testar o transporte SERIAL real
# (open/stty/tty.ReadStream) contra o simulador exposto pela ponte. Uso: python3 pty_tcp_relay.py PORT
import os, pty, socket, select, sys, tty
port = int(sys.argv[1])
master, slave = pty.openpty()
tty.setraw(master)
print(os.ttyname(slave), flush=True)
s = socket.create_connection(('127.0.0.1', port))
while True:
    r, _, _ = select.select([master, s], [], [], 30)
    if not r:
        break
    if master in r:
        try:
            d = os.read(master, 1024)
        except OSError:
            break
        if not d:
            break
        s.sendall(d)
    if s in r:
        d = s.recv(1024)
        if not d:
            break
        os.write(master, d)
