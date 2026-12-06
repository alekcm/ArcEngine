#!/usr/bin/env bash
# ==========================================================================
#  ArcEngine — запуск игры (Linux / macOS)
#  Поднимает локальный сервер без кэша (tools/dev-server.mjs) и открывает браузер.
#  Нужен только Node.js, зависимостей у движка нет.
#
#    ./run.sh                -> порт 8080 (или следующий свободный), браузер откроется
#    ./run.sh 9000           -> порт 9000
#    ./run.sh 9000 --no-open -> браузер не открывать
#
#  После запуска игра:  http://localhost:8080/?eu
#  (или нажмите F8 на открытой странице — слой Europa Universalis откроется поверх)
# ==========================================================================
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
    echo ""
    echo "  [x] Node.js не найден в PATH."
    echo "      Установите LTS с https://nodejs.org/ и запустите файл снова."
    echo ""
    exit 1
fi

PORT_ARG=""
OPEN_ARG=""
for arg in "$@"; do
    case "$arg" in
        --no-open) OPEN_ARG="--no-open" ;;
        ''|*[!0-9]*) : ;;
        *) PORT_ARG="--port=$arg" ;;
    esac
done

exec node tools/dev-server.mjs $PORT_ARG $OPEN_ARG
