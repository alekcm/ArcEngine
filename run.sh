#!/usr/bin/env bash
# ==========================================================================
#  ArcEngine — EU4: The Grand Campaign (S2-01)
#
#  Запускает ИГРОВОЙ сервер (tools/eu-server.mjs) и открывает браузер.
#  Именно он отдаёт страницу и держит живой стол: лобби, места и состояние
#  партии работают только с ним.
#
#  Нужен только Node.js, зависимостей у движка нет.
#
#    ./run.sh                -> порт 8090 (или следующий свободный), браузер откроется
#    ./run.sh 9000           -> порт 9000
#    ./run.sh 9000 --no-open -> браузер не открывать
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

echo ""
echo "  EU4: The Grand Campaign — игровой сервер"
echo "  ----------------------------------------------"
echo "  Браузер откроется на столе игры."
echo "  Ctrl+C — остановить."
echo ""

exec node tools/eu-server.mjs $PORT_ARG $OPEN_ARG
