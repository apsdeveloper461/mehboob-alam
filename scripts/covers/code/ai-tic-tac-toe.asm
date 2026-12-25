Minimax PROC, boardPtr:ptr BYTE
    push ebp
    mov ebp, esp
    sub esp, 12           ; Allocate space for 3 local variables: tempBestScore (4), tempScore (4), returnValue (4)
    pushad

    ; Check if game is over
    push boardPtr
    call CheckWinner
    add esp, 4            ; Clean up stack (1 argument)
    cmp eax, 1            ; 'X' wins
    jne CheckOWin
    mov eax, 1
    jmp StoreResult

CheckOWin:
    cmp eax, 2            ; 'O' wins
    jne CheckDrawMM
    mov eax, -1
    jmp StoreResult

CheckDrawMM:
    cmp eax, 3            ; Draw
    jne ContinueMinimax
    mov eax, 0
    jmp StoreResult

