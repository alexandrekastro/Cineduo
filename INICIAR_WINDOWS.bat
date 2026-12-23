@echo off
chcp 65001 >nul
cd /d "%~dp0"
title CineDuo - Nosso ranking de filmes
setlocal
set "network_arg="
if "%~1"=="--network" set "network_arg=--network"
if exist "%~dp0runtime\python.exe" (
    "%~dp0runtime\python.exe" -B -u "%~dp0app.py" %network_arg%
    if errorlevel 1 pause
    exit /b
)
where py >nul 2>nul
if not errorlevel 1 (
    py -3 app.py %network_arg%
) else (
    where python >nul 2>nul
    if not errorlevel 1 (
        python app.py %network_arg%
    ) else (
        echo.
        echo ERRO: Python nao foi encontrado no computador.
        echo Instale o Python em https://www.python.org/downloads/
        echo Na instalacao, marque "Add Python to PATH".
        pause
    )
)
if errorlevel 1 pause
