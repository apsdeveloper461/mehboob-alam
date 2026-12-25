    public string addNewUser(User admin,string role, string name, string email, string password = "password", bool activationStatus = true)
    {
        Debug.WriteLine(role + name);
        return admin.AddUser(role, name, email, password, activationStatus);
    }

    public List<User> displayUsers(User admin)
    {
        return admin.GetAllUsers();
    }
    public string updateUser(User admin, int id, string role, string name, string email, string password, bool activationStatus)
    {
        return admin.UpdateUser(id,email, name, password,role, activationStatus);
    }

    public string addNewProject(User admin,string title, string description, List<string> AssignedToUserEmails)
    {
        return admin.AddProject(title, description, AssignedToUserEmails);
    }
    public string updateProject(User admin,int pid,string title,string description)
    {
        return admin.UpdateProject(pid, title, description);
    }
    public List<Project> displayProject(User admin)
    {
        return admin.GetAllProject();
    }

    public string markProjectAsComplete(User admin, int id)
    {
