
    // Update is called once per frame 
    void FixedUpdate()
    {

        // We need to adjust the Y to 0 beacuse it means up/down, so only update x and z
        Vector3 movement = new Vector3(movementX, 0.0f, movementY);
        // Multiply the movement by your speed variable
        rb.AddForce(movement * speed);
    }

    private void OnTriggerEnter(Collider other)
    {
        // Check if the player collides with an object tagged as "Pick Up"
        if (other.gameObject.CompareTag("Pickup"))
        {
            // Deactivate the Pick Up object
            other.gameObject.SetActive(false);

            // Increment the score
            score++;
            SetCountText();
        }
    }


