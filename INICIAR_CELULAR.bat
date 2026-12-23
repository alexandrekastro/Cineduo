@echo off
cd /d "%~dp0"
echo Este modo permite que outros aparelhos na rede leiam e alterem o catalogo sem senha.
echo Use somente uma rede privada de confianca. Feche o CineDuo anterior antes de iniciar.
call "%~dp0INICIAR_WINDOWS.bat" --network
