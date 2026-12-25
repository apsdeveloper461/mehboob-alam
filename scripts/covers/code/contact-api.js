// @desc Get Contacts
// @route GET /api/contacts
// @access private
const getContacts = asyncHandler(async (req, res) => {
    const contact = await ContactModel.find({user_id:req.user.id});
    res.status(200).json(contact);
});
// @desc Create contact
// @route POST /api/contacts
// @access private
const createContact = asyncHandler(async (req, res) => {
    console.log(req.body);
    const { name, email, phone } = req.body;
    if (!email && !name && !phone) {
        res.status(400);
        throw new Error("All fields are mandtory");
    }
    const contact = await ContactModel.create({
        name, email, phone,user_id:req.user.id
    });
    res.status(201).json(contact);
});
// @desc Get Contact
// @route GET /api/contacts
// @access private
const getContact = asyncHandler(async (req, res) => {
    const contact=await ContactModel.findById(req.params.id);
