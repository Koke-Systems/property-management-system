// ================================================================
// DEPENDENCY INJECTION & CONFIGURATION
// ================================================================

var express = require('express');
var dotenv = require('dotenv');
var cors = require('cors');
var mongoose = require("mongoose");
var fs = require("fs");
var moment = require("moment");
var async = require("async");
var formidable = require("formidable");
var session = require("cookie-session");
var bodyParser = require("body-parser");
var connectDB = require('./config/db.js');

// ================================================================
// LOGGING
// ================================================================

var logging = require("./lib/classLogging");
var log = new logging();
var ProcName = "PropertyManagement";

// ================================================================
// ENV & CONFIG
// ================================================================

dotenv.config();

// ✅ FIXED: "require" not "requre"
var conf = require("./config/sysconfig");

// ✅ FIXED: Use config properly
var dbUrl = conf.mongoDB ? conf.mongoDB.url : process.env.MONGODB_URI;
var port = process.env.PORT || conf.ui_port || 3000;  // ✅ FIXED: "process" not "processs"
var clientURL = process.env.CLIENT_URL || "http://localhost:5173";

var app = express();
var FirstConnect = true;

// ================================================================
// STATIC FILES
// ================================================================

app.use(express.static(__dirname + "/public"));

// ================================================================
// BODY PARSERS
// ================================================================

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.text());

// ================================================================
// CORS
// ================================================================

app.use(cors({
  origin: clientURL,
  methods: ["GET", "POST", "PUT", "DELETE"],
  credentials: true
}));

// ================================================================
// SESSION MANAGEMENT
// ================================================================

var SessionActive = conf.SessionTimeoutMin ? conf.SessionTimeoutMin : 30;
app.use(
  session({
    name: "session",
    keys: [process.env.SESSION_SECRET || "eg[isfd-8yF9-7w2315df{}+Ijsli;;to8"],
    maxAge: SessionActive * 60 * 1000,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" ? true : false,
  })
);

// ================================================================
// REQUEST LOGGING MIDDLEWARE
// ================================================================

app.use(function(req, res, next) {
  log.WriteToFile(ProcName, `${req.method} ${req.url} - Request from ${req.ip}`);
  if (req.body && Object.keys(req.body).length > 0) {
    log.WriteToFile(ProcName, `Body: ${JSON.stringify(req.body)}`);
  }
  next();
});

// ================================================================
// DB CONNECTION - ✅ FIXED: Only ONE definition
// ================================================================

function DbConnect() {
  if (dbUrl) {
    mongoose.connect(dbUrl, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    log.WriteToFile(ProcName, "Attempting MongoDB connection...");
  } else {
    log.WriteToFile(ProcName, "ERROR: No MongoDB URL found!");
  }
}

function DbDisconnect() {
  mongoose.connection.close(function() {
    log.WriteToFile(ProcName, "Cleared DB Link");
    setTimeout(function() {
      log.WriteToFile(ProcName, "Attempting DB Reconnection...");
      DbConnect();
    }, 10000);
  });
}

// ================================================================
// DB EVENT HANDLERS - ✅ FIXED: Only ONE definition
// ================================================================

mongoose.connection.on("connected", function() {
  log.WriteToFile(ProcName, "✅ MongoDB: Connection Established.");
  if (FirstConnect) {
    const server = app.listen(port);
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;
    FirstConnect = false;
    log.WriteToFile(ProcName, `🚀 Server running at http://localhost:${port}/`);
    log.WriteToFile(ProcName, `📊 Environment: ${process.env.NODE_ENV || 'development'}`);
  }
});

mongoose.connection.on("error", function(err) {
  log.WriteToFile(ProcName, `❌ MongoDB: Connection Error: ${err.message}`);
  return DbDisconnect();
});

mongoose.connection.on("disconnected", function() {
  log.WriteToFile(ProcName, "⚠️ Mongoose default connection disconnected");
  return DbDisconnect();
});

// Initial DB Connection
DbConnect();

// ================================================================
// PROPERTY MANAGEMENT ROUTES
// ================================================================

// ✅ IMPORT YOUR ROUTES
var  loginRoutes = require('./routes/login/loginRouter.js');
//var authRoutes = require('./routes/auth');
var clientRoutes = require('./routes/clients');
var propertyRoutes = require('./routes/properties');
var roomRoutes = require('./routes/rooms');
var paymentRoutes = require('./routes/payments');
var eventRoutes = require('./routes/events');
var workerRoutes = require('./routes/workerRoutes');

// ✅ USE YOUR ROUTES
app.use(loginRoutes);
//app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/workers', workerRoutes);

// ================================================================
// HEALTH CHECK
// ================================================================

app.get("/", function(req, res) {
  res.send({
    status: 'OK',
    message: '🚀 Property Management API is running...',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// ================================================================
// 404 HANDLER
// ================================================================

app.get("*", function(req, res) {
  log.WriteToFile(ProcName, `404: ${req.url} - Not Found`);
  res.status(404).json({
    error: 'Route not found',
    path: req.url
  });
});

// ================================================================
// GLOBAL ERROR HANDLER
// ================================================================

app.use(function(err, req, res, next) {
  log.WriteToFile(ProcName, `❌ ERROR: ${err.message}`);
  log.WriteToFile(ProcName, `Stack: ${err.stack}`);
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// ================================================================
// EXPORT
// ================================================================

module.exports = app;