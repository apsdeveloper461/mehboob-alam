# Remove HTML tags
def remove_html_tags(text):
    clean = re.compile('<.*?>')
    return re.sub(clean, '', text)

df['review']=df['review'].apply(remove_html_tags)

# remove the stop words
def remove_stopwords(text):
    stop_words = set(stopwords.words('english'))
    words = text.split()
    filtered_words = [word for word in words if word not in stop_words]
    return ' '.join(filtered_words)

vectorizer = CountVectorizer()

X_counts = vectorizer.fit_transform(df['text'])
arr = tfidf.fit_transform(X_counts).toarray()
# Display the TF-IDF array in a formatted way
pd.set_option('display.precision', 3)
