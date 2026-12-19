#!/bin/bash
cd "$(dirname "$0")"
echo "Kule Tango sunucusu başlatılıyor..."
(sleep 1.2 && open "http://localhost:8080") &
python3 server.py 8080
