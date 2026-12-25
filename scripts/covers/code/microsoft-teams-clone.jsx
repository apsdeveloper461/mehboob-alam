    const history = useHistory();  
    const { user } = useAuth(); 
    const [loading, setLoading] = useState(true);

    const handleVideoCall = () => {
        window.open('https://microsoft-teams-video-call.netlify.app/');
    };

    const handleLogout = async () => {
        await auth.signOut();

        history.push('/');
    }

    const getFile = async (url) => {
        const response = await fetch(url);
        const data = await response.blob();

        return new File([data], "userPhoto.jpg", { type: 'image/jpeg' })
    }

    useEffect(() => {
        if(!user){
            history.push('/');

            return;
        }
        axios.get('https://api.chatengine.io/users/me', {
            headers: {
