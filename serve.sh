#!/bin/sh
# Запуск сайта локально: http://localhost:8080
# (по file:// видео YouTube не работают — нужен локальный сервер)
# Очередь подключений увеличена: страница запрашивает больше 30 файлов сразу,
# а у стандартного python3 -m http.server очередь из 5, он теряет запросы и сайт открывается сломанным.
cd "$(dirname "$0")" && echo "Открой http://localhost:8080" && exec python3 -c '
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

class Server(ThreadingHTTPServer):
    request_queue_size = 256

Server(("", 8080), SimpleHTTPRequestHandler).serve_forever()
'
