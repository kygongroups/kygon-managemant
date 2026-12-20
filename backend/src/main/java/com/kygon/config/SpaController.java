package com.kygon.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {

    @GetMapping({
            "/",
            "/login",
            "/dashboard",
            "/employees",
            "/employees/{id}",
            "/departments",
            "/projects",
            "/projects/{id}",
            "/tasks",
            "/clients",
            "/crm",
            "/finance",
            "/hr",
            "/work-reports",
            "/documents",
            "/reports",
            "/notifications",
            "/audit-logs",
            "/settings",
            "/profile"
    })
    public String forwardToSpa() {
        return "forward:/index.html";
    }
}

