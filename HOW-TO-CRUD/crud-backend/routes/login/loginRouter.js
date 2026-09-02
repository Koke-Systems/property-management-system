

const express = require("express");
const router = express.Router();

// ================================================================
// LIBRARY IMPORTS - Business Logic Layers
// ================================================================

// ParamLib: Handles system parameters and configuration
const ParamLib = require("../../lib/classParam");
// HtmlLib: Handles session management and page data
const HtmlLib = require("../../lib/classHtml");
// UserLib: Handles user CRUD operations and authentication
const UserLib = require("../../lib/classUser");
// LogLib: Handles logging to files and database
const LogLib = require("../../lib/classLogging");
// PackStnLib: Checks if user is at a packing station
//const PackStnLib = require("../../lib/classPackingStn");

// ================================================================
// INITIALIZE LIBRARIES - Create instances
// ================================================================

const param = new ParamLib();      // System parameters
const html = new HtmlLib();        // Session & page management
const user = new UserLib();        // User authentication
const log = new LogLib();          // Logging
//const packstn = new PackStnLib();  // Packing station detection

// ================================================================
// HELPER: Set User Session
// ================================================================
// PURPOSE: Creates user session with all privileges after successful login
// HOW IT WORKS:
//   1. Stores basic user info in session (name, username)
//   2. Queries database for user's groups
//   3. Builds privilege list from all groups
//   4. Updates user's last login timestamp
// RETURNS: Updated user document
// ================================================================

async function SetSession(req, UserData) {
    // ---- STEP 1: Store basic user information in session ----
    req.session.userid = UserData.FirstName;      // User's first name
    req.session.surname = UserData.LastName;       // User's last name
    req.session.username = UserData.UserID;        // Unique username

    // ---- STEP 2: Prepare to collect user privileges ----
    let UserPriv = [];          // Array to store all privileges
    let UserGroup = UserData.UserGroup;  // Groups user belongs to

    // ---- STEP 3: Query database for group settings ----
    // Find all group configurations that match user's groups
    const Resp = await param.Find({
        ParameterName: "UserGroupSettings",
        "Fields.GroupName": { $in: UserGroup }
    });

    // ---- STEP 4: Build privilege list from groups ----
    if (Resp.Params) {
        // Loop through each group the user belongs to
        for (let Param of Resp.Params) {
            let GroupFunctions = Param.Fields.GroupFunctions;
            // Loop through each function/privilege in the group
            for (let func of GroupFunctions) {
                // Add privilege if not already in list (avoid duplicates)
                if (UserPriv.indexOf(func) < 0) {
                    UserPriv.push(func);
                }
            }
        }
    }

    // ---- STEP 5: Store privileges and groups in session ----
    req.session.UserPriv = UserPriv;     // User's permissions
    req.session.UserGroup = UserData.UserGroup;  // User's groups

    // ---- STEP 6: Update user's last login timestamp ----
    UserData.LastLogin = moment(new Date()).format("YYYY-MM-DD HH:mm:ss");
    const UpdatedUser = await user.Update(UserData);
    
    return UpdatedUser.SavedDoc;
}

// ================================================================
// HELPER: Determine Redirect After Login
// ================================================================
// PURPOSE: Decides where to send user after successful login
// HOW IT WORKS:
//   1. Gets user's IP address
//   2. Checks if IP is registered as a packing station
//   3. If yes → redirect to packing station page
//   4. If no → redirect to dashboard
// RETURNS: { redirect: string, station: boolean }
// ================================================================

async function DetermineRedirectOnLogon(req) {
    // Get client's IP address from request
    const StnIP = html.getIpAddress(req);

    // Check if IP belongs to a packing station
    const Resp = await packstn.FindOne({ IpAddress: StnIP });
    
    if (Resp.Rec) {
        // User is at a packing station → send to packing station page
        return { redirect: "/api/packingstn", station: true };
    }
    
    // Regular user → send to dashboard
    return { redirect: "/api/dashboard", station: false };
}

// ================================================================
// ROUTE: GET Login Page Data
// ================================================================
// ENDPOINT: GET /api/auth/login
// PURPOSE: Returns login page configuration for React frontend
// WHAT IT DOES:
//   1. Creates default view data
//   2. Checks for any session messages (errors)
//   3. Returns JSON with page data
// ================================================================

router.get("/api/auth/login", async function (req, res) {
    try {
        // Create default view data (user info, URLs, timeout settings)
        let Data = html.createDefaultView(null);
        
        // If there's a message in session (e.g., "Invalid credentials")
        if (req.session.msg) {
            Data.alertMsg = req.session.msg;  // Pass message to frontend
            delete req.session.msg;            // Clear it after reading
        }

        // Return JSON for React frontend
        res.json({
            success: true,
            page: "login",
            data: Data,
            message: Data.alertMsg || null
        });
    } catch (err) {
        // Handle any errors
        res.status(500).json({
            success: false,
            error: "Failed to load login page",
            message: err.message
        });
    }
});

// ================================================================
// ROUTE: POST Login
// ================================================================
// ENDPOINT: POST /api/auth/login
// PURPOSE: Authenticates user credentials
// REQUEST BODY: { username: string, password: string }
// WHAT IT DOES:
//   1. Validates username and password are provided
//   2. Gets login details from request
//   3. Finds user in database by username
//   4. Compares password with stored hash
//   5. Checks if password needs confirmation
//   6. Creates session if valid
//   7. Returns user data and redirect URL
// ================================================================

router.post("/api/auth/login", async function (req, res) {
    try {
        // ---- STEP 1: Validate input ----
        const { username, password } = req.body;

        // Check if both username and password were provided
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                error: "Missing credentials",
                message: "Username and password are required"
            });
        }

        // ---- STEP 2: Get login details from request ----
        // This validates the request format and extracts credentials
        const LoginResp = await user.GetLoginDetails(req);
        if (!LoginResp) {
            req.session.msg = "Failed to authenticate user";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: "Invalid username or password"
            });
        }

        const eUser = LoginResp;

        // ---- STEP 3: Find user in database ----
        // Search for user by username (case-insensitive)
        const Resp = await user.FindOne(
            LoginResp.Username.toLowerCase(),  // Username (lowercase)
            LoginResp.Password,                 // Password
            true                                // Include sensitive fields
        );

        // ---- STEP 4: Handle authentication errors ----
        if (Resp.Err) {
            req.session.msg = "Failed to authenticate user";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: "Invalid username or password"
            });
        }

        if (!Resp.User) {
            req.session.msg = "Failed to authenticate user";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: "Invalid username or password"
            });
        }

        if (Resp.Batch) {
            req.session.msg = "Failed to authenticate user";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: "Account locked or inactive"
            });
        }

        // ---- STEP 5: Check if password needs confirmation ----
        // If user hasn't confirmed their password (first login or reset)
        if (!Resp.User.ConfirmedPassword) {
            // Store username for password change flow
            req.session.userid = eUser;
            return res.json({
                success: true,
                requiresPasswordChange: true,
                message: "Password change required",
                username: eUser.Username,
                redirect: "/api/auth/validate-password"
            });
        }

        // ---- STEP 6: Create session ----
        // Store user data and privileges in session
        await SetSession(req, Resp.User);

        // ---- STEP 7: Determine where to redirect ----
        const redirect = await DetermineRedirectOnLogon(req);

        // ---- STEP 8: Return success response ----
        res.json({
            success: true,
            message: "Login successful",
            redirect: redirect.redirect,
            user: {
                username: Resp.User.UserID,
                firstName: Resp.User.FirstName,
                lastName: Resp.User.LastName,
                groups: Resp.User.UserGroup,
                privileges: req.session.UserPriv || []
            }
        });

    } catch (err) {
        // ---- STEP 9: Handle unexpected errors ----
        res.status(500).json({
            success: false,
            error: "Login failed",
            message: err.message
        });
    }
});

// ================================================================
// ROUTE: POST Validate Password
// ================================================================
// ENDPOINT: POST /api/auth/validate-password
// PURPOSE: Sets new password for user (first login or reset)
// REQUEST BODY: { password: string }
// WHAT IT DOES:
//   1. Validates new password
//   2. Hashes password (bcrypt)
//   3. Updates user record
//   4. Logs the action
//   5. Creates session
// ================================================================

router.post("/api/auth/validate-password", async function (req, res) {
    try {
        const { password } = req.body;

        // ---- STEP 1: Validate password ----
        if (!password) {
            return res.status(400).json({
                success: false,
                error: "Password required",
                message: "Please provide a password"
            });
        }

        // ---- STEP 2: Get user from session ----
        const Resp = await user.CompareLoginDetails(req);

        if (!Resp) {
            req.session.msg = "Failed to authenticate user";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: "Invalid credentials"
            });
        }

        if (!Resp.Username) {
            req.session.msg = Resp.Err || "Authentication failed";
            return res.status(401).json({
                success: false,
                error: "Authentication failed",
                message: req.session.msg
            });
        }

        const UserUpdate = Resp.Username;

        // ---- STEP 3: Find and update user ----
        const UserResp = await user.FindOneRec({ UserID: UserUpdate.toLowerCase() });
        const User = UserResp.Rec;

        // Update user's password and confirmation status
        User.ConfirmedPassword = true;   // Mark as confirmed
        User.Password = password;         // Set new password (will be hashed)

        await user.UpdateUser(User);

        // ---- STEP 4: Log the password change ----
        await log.WriteUserTrToDB(
            param,                                           // Parameter library
            "ManageUsers",                                   // Function name
            UserUpdate,                                      // Transaction ID
            `User Password Updated: ${UserUpdate}`,         // Log message
            "SYSTEM"                                         // User (SYSTEM = automated)
        );

        // ---- STEP 5: Create session ----
        await SetSession(req, User);

        // ---- STEP 6: Determine redirect ----
        const redirect = await DetermineRedirectOnLogon(req);

        // ---- STEP 7: Return success ----
        res.json({
            success: true,
            message: "Password validated successfully",
            redirect: redirect.redirect,
            user: {
                username: User.UserID,
                firstName: User.FirstName,
                lastName: User.LastName,
                groups: User.UserGroup
            }
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: "Password validation failed",
            message: err.message
        });
    }
});

// ================================================================
// ROUTE: GET Logout
// ================================================================
// ENDPOINT: GET /api/auth/logout
// PURPOSE: Logs user out and destroys session
// WHAT IT DOES:
//   1. Gets logged-in username
//   2. Deletes all session data
//   3. Returns success response
// ================================================================
/*
router.get("/api/auth/logout", html.requireLoginAPI, async function (req, res) {
    try {
        const loggedInUser = req.session.username;

        // ---- STEP 1: Clear all session data ----
        delete req.session.userid;        // Remove first name
        delete req.session.surname;       // Remove last name
        delete req.session.username;      // Remove username
        delete req.session.UserPriv;      // Remove privileges
        delete req.session.UserGroup;     // Remove groups

        // ---- STEP 2: Return success ----
        res.json({
            success: true,
            message: `User ${loggedInUser || 'unknown'} logged out successfully`
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: "Logout failed",
            message: err.message
        });
    }
});
*/
// ================================================================
// ROUTE: GET Session Status
// ================================================================
// ENDPOINT: GET /api/auth/session
// PURPOSE: Checks if user is currently authenticated
// WHAT IT DOES:
//   1. Validates session
//   2. Returns user data if authenticated
//   3. Returns isAuthenticated: false if not
// ================================================================

router.get("/api/auth/session", async function (req, res) {
    try {
        // Validate the current session
        const sessionData = await html.validateSession(req);
        
        if (!sessionData) {
            // No valid session found
            return res.json({
                isAuthenticated: false,
                user: null
            });
        }

        // Valid session - return user data
        res.json({
            isAuthenticated: true,
            user: {
                username: sessionData.username,
                firstName: req.session.userid || null,
                lastName: req.session.surname || null,
                groups: req.session.UserGroup || [],
                privileges: req.session.UserPriv || []
            }
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: "Failed to get session",
            message: err.message
        });
    }
});

// ================================================================
// ROUTE: POST Check Privilege
// ================================================================
// ENDPOINT: POST /api/auth/check-privilege
// PURPOSE: Checks if user has a specific privilege
// REQUEST BODY: { privilege: string }
// WHAT IT DOES:
//   1. Gets privilege from request
//   2. Checks if user's privileges include it
//   3. Returns true/false
// ================================================================

router.post("/api/auth/check-privilege", html.requireLoginAPI, async function (req, res) {
    try {
        const { privilege } = req.body;
        
        if (!privilege) {
            return res.status(400).json({
                success: false,
                error: "Privilege required"
            });
        }

        // Check if user has the requested privilege
        const userPrivileges = req.session.UserPriv || [];
        const hasPrivilege = userPrivileges.includes(privilege);

        res.json({
            success: true,
            hasPrivilege: hasPrivilege,
            privilege: privilege
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: "Failed to check privilege",
            message: err.message
        });
    }
});

// ================================================================
// ROUTE: GET User Info
// ================================================================
// ENDPOINT: GET /api/auth/user-info
// PURPOSE: Returns detailed user information
// WHAT IT DOES:
//   1. Gets user data from session
//   2. Returns complete user info
// ================================================================

router.get("/api/auth/user-info", html.requireLoginAPI, async function (req, res) {
    try {
        const userInfo = {
            username: req.session.username,
            firstName: req.session.userid,
            lastName: req.session.surname,
            groups: req.session.UserGroup || [],
            privileges: req.session.UserPriv || [],
            sessionTimeout: html.getSessionTimeout()
        };

        res.json({
            success: true,
            user: userInfo
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: "Failed to get user info",
            message: err.message
        });
    }
});

// ================================================================
// EXPORT ROUTER
// ================================================================

module.exports = router;

