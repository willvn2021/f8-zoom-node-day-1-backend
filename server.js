import { createServer } from "node:http";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const port = process.env.PORT || 3000;
const ALLOWED_ORIGIN = process.env.CLIENT_URL || "*";

//db
let taskId = 1;
const db = {
    tasks: [{}],
};

// fallback nếu không dùng env
const allowOrigins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "https://github.com/willvn2021/",
];

function serverResponse(req, res, data) {
    let allowOrigin = null;

    if (ALLOWED_ORIGIN && ALLOWED_ORIGIN !== "*") {
        if (req.headers && req.headers.origin) {
            // Kiểm tra origin có khớp với ALLOWED_ORIGIN
            if (req.headers.origin === ALLOWED_ORIGIN.replace(/\/$/, "")) {
                allowOrigin = req.headers.origin;
            }
        } else {
            // Không có Origin header (curl, Postman)
            allowOrigin = "*";
        }
    } else {
        // Fallback: allowOrigins
        if (req.headers && req.headers.origin) {
            const foundOrigin = allowOrigins.find((_origin) => {
                return (
                    _origin.toLowerCase() === req.headers.origin.toLowerCase()
                );
            });

            if (foundOrigin) {
                allowOrigin = foundOrigin;
            }
        } else {
            allowOrigin = "*";
        }
    }

    res.writeHead(data.status, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowOrigin || "*",
    });
    res.end(JSON.stringify(data));
}

const server = createServer((req, res) => {
    if (req.url.includes("favicon.ico")) {
        return res.end("Skip");
    }

    // Handle CORS preflight requests
    if (req.method === "OPTIONS") {
        let allowOrigin = "*";

        // Ưu tiên dùng ALLOWED_ORIGIN từ env
        if (ALLOWED_ORIGIN && ALLOWED_ORIGIN !== "*") {
            if (req.headers && req.headers.origin) {
                if (req.headers.origin === ALLOWED_ORIGIN.replace(/\/$/, "")) {
                    allowOrigin = req.headers.origin;
                }
            }
        } else {
            // Fallback: Dùng mảng allowOrigins
            if (req.headers && req.headers.origin) {
                const foundOrigin = allowOrigins.find((_origin) => {
                    return (
                        _origin.toLowerCase() ===
                        req.headers.origin.toLowerCase()
                    );
                });
                if (foundOrigin) {
                    allowOrigin = foundOrigin;
                }
            }
        }

        res.writeHead(200, {
            "Access-Control-Allow-Origin": allowOrigin,
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
        });
        return res.end();
    }

    let response = {
        status: 200,
    };

    // [GET] /api/tasks
    if (req.method === "GET" && req.url === "/api/tasks") {
        response.data = db.tasks;
        serverResponse(req, res, response);
        return;
    }

    //[GET] /api/tasks/:id
    if (req.method === "GET" && req.url.startsWith("/api/tasks/")) {
        const id = +req.url.split("/").pop();
        const task = db.tasks.find((_task) => _task.id === id);

        if (task) {
            response.data = task;
        } else {
            response.status = 404;
            response.message = "Không tìm thấy tài nguyên";
        }

        serverResponse(req, res, response);
        return;
    }

    //[POST] /api/tasks
    if (req.method === "POST" && req.url === "/api/tasks") {
        let body = "";
        req.on("data", (buffer) => {
            body += buffer.toString();
        });

        req.on("end", () => {
            const payload = JSON.parse(body);
            const newTask = {
                id: taskId++,
                title: payload.title,
                isComplete: false,
            };

            db.tasks.push(newTask);

            response.status = 201;
            response.data = newTask;

            serverResponse(req, res, response);
        });

        return;
    }

    //[PUT] /api/tasks/:id
    if (req.method === "PUT" && req.url.startsWith("/api/tasks/")) {
        const id = +req.url.split("/").pop();

        let body = "";
        req.on("data", (buffer) => {
            body += buffer.toString();
        });

        req.on("end", () => {
            const task = db.tasks.find((_task) => _task.id === id);

            if (!task) {
                response.status = 404;
                response.message = "Không tìm thấy task";
                serverResponse(req, res, response);
                return;
            }

            const payload = JSON.parse(body);
            task.title = payload.title;
            task.isComplete = payload.isComplete;

            response.data = task;
            serverResponse(req, res, response);
        });

        return;
    }

    //[DELETE] /api/tasks/:id
    if (req.method === "DELETE" && req.url.startsWith("/api/tasks/")) {
        const id = +req.url.split("/").pop();
        const taskIndex = db.tasks.findIndex((_task) => _task.id === id);

        if (taskIndex === -1) {
            response.status = 404;
            response.message = "Không tìm thấy task";
            serverResponse(req, res, response);
            return;
        }

        db.tasks.splice(taskIndex, 1);

        response.message = "Xóa task thành công";
        serverResponse(req, res, response);
        return;
    }

    //Bypass CORS GET URL
    if (req.url.startsWith("/bypass-cors")) {
        const fullUrl = new URL(req.url, `http://${req.headers.host}`);
        const queryParams = fullUrl.searchParams;
        const targetUrl = queryParams.get("url");

        if (!targetUrl) {
            serverResponse(req, res, {
                status: 400,
                message: "Thiếu parameter 'url'",
            });
            return;
        }

        let body = "";
        req.on("data", (buffer) => {
            body += buffer.toString();
        });

        req.on("end", () => {
            const options = {
                method: req.method,
                headers: {
                    "Content-Type": "application/json",
                },
            };

            if (!["GET", "HEAD"].includes(req.method) && body) {
                options.body = body;
            }

            fetch(targetUrl, options)
                .then((fetchRes) => fetchRes.json())
                .then((result) => {
                    serverResponse(req, res, {
                        status: 200,
                        data: result,
                    });
                })
                .catch((error) => {
                    serverResponse(req, res, {
                        status: 500,
                        message: "Lỗi khi gọi API: " + error.message,
                    });
                });
        });
        return;
    }

    // [GET] /api/f8/banners - by pass CORS
    if (req.method === "GET" && req.url === "/api/f8/banners") {
        fetch(
            "https://api-gateway.fullstack.edu.vn/api/banners?placement=home&type=slideshow"
        )
            .then((res) => res.json())
            .then((result) => {
                serverResponse(req, res, {
                    status: 200,
                    data: result.data,
                });
            });

        return;
    }
});

server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port}`);
});
