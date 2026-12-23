// Console launcher for the Windows x64 portable distribution.
#include <windows.h>
#include <process.h>
#include <stdio.h>
#include <wchar.h>

static int fail(const char *message) {
    fprintf(stderr, "\n%s\nPressione Enter para fechar.\n", message);
    getchar();
    return 1;
}

int main(void) {
    wchar_t path[32768];
    DWORD n = GetModuleFileNameW(NULL, path, ARRAYSIZE(path));
    if (!n || n >= ARRAYSIZE(path) || !wcsrchr(path, L'\\'))
        return fail("Nao foi possivel localizar a pasta do CineDuo.");
    wcsrchr(path, L'\\')[1] = L'\0';
    if (!SetCurrentDirectoryW(path))
        return fail("Nao foi possivel abrir a pasta do CineDuo.");

    SetConsoleTitleW(L"CineDuo - Catalogo e Ranking");
    const wchar_t *python = L".\\runtime\\python.exe";
    if (GetFileAttributesW(python) == INVALID_FILE_ATTRIBUTES ||
        GetFileAttributesW(L"app.py") == INVALID_FILE_ATTRIBUTES)
        return fail("Extraia o ZIP completo antes de executar o CineDuo.exe.");

    intptr_t result = _wspawnl(_P_WAIT, python, python, L"-B", L"-u", L"app.py", NULL);
    if (result != 0)
        return fail("Verifique a mensagem acima e se o CineDuo ja esta aberto.");
    return 0;
}
