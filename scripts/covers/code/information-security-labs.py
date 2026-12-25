def ConvertToCipyerText(plaintext,key):
    CipyerText=""
    plaintext=plaintext.upper()
    for i in range(len(plaintext)):
        CipyerText+=chr((ord(plaintext[i]) + ord(key[i]))%26 + ord('A'))
    return CipyerText


def ConvertTOFullCipyerText(plain,k):

    plain=RemoveAllNonAlpha(plain)
    k=RemoveAllNonAlpha(k)
    resized_key = ReisizeTheKey(plain,k)
    cipher_text = ConvertToCipyerText(plain, resized_key)
    print("PlainText :    ",plain,len(plain))
    print("CipyerText : ",cipher_text,len(cipher_text))
    return cipher_text
