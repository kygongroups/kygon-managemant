package com.kygon;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class KygonApplication {

    public static void main(String[] args) {
        SpringApplication.run(KygonApplication.class, args);
    }
}

