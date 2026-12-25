            $stmt = $this->db->prepare("SELECT * FROM users WHERE email = ? AND role = ? AND status = 'active'");
            $stmt->execute([$email, $role]);
            $user = $stmt->fetch();
            
            if (!$user) {
                return ['success' => false, 'message' => 'Invalid credentials or account not found'];
            }
            
            if (!password_verify($password, $user['password'])) {
                return ['success' => false, 'message' => 'Invalid password'];
            }
            
            // Set session
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['user_name'] = $user['first_name'] . ' ' . $user['last_name'];
            $_SESSION['email'] = $user['email'];
            
            // Log activity
            logActivity($user['id'], 'LOGIN', 'User logged in successfully');
            
            return [
                'success' => true,
                'message' => 'Login successful',
                'redirect' => $this->getDashboardUrl($role)
            ];
            
