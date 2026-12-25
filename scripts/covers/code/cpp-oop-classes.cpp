class Rational
{
private:
    int numerator;
    int denominator;
public:
    Rational(int , int);
    Rational();
    void setnumerator(int);
    void setdenumerator(int);
    int getnumerator() const;
    int getdenumerator() const;
    Rational operator+(const Rational&);
    Rational operator+(const int&);
    Rational operator-(const Rational&);
    Rational operator-(const int&);
    Rational operator*(const Rational&);
    Rational operator*(const int&);
    Rational operator/(const Rational&);
    Rational operator/(const int&);

    Rational& operator+=(const Rational& other);
    Rational& operator-=(const Rational& other);
    Rational& operator*=(const Rational& other);
    Rational& operator/=(const Rational& other);

    Rational& operator++();
    Rational& operator--();
    Rational operator++(int);
