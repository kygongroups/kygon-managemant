package com.kygon.config;

import com.kygon.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@RequiredArgsConstructor
public class DemoPasswordInitializer implements CommandLineRunner {

    private static final List<String> DEMO_EMAILS = List.of(
            "admin@kygon.com",
            "manager@kygon.com",
            "employee@kygon.com",
            "client@acme.com"
    );

    private final AppProperties appProperties;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (!appProperties.getSeed().isDemoPasswords()) {
            return;
        }
        for (String email : DEMO_EMAILS) {
            userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(email).ifPresent(user -> {
                if (!passwordEncoder.matches("Kygon@2026", user.getPasswordHash())) {
                    user.setPasswordHash(passwordEncoder.encode("Kygon@2026"));
                    userRepository.save(user);
                }
            });
        }
    }
}

