import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { serveFile } from "./storage";

const http = httpRouter();

auth.addHttpRoutes(http);
http.route({ path: "/files", method: "GET", handler: serveFile });
http.route({ path: "/files", method: "OPTIONS", handler: serveFile });

export default http;
