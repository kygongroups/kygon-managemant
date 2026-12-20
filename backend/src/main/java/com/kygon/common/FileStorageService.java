package com.kygon.common;

import com.kygon.config.AppProperties;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FileStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 20L * 1024 * 1024; // 20 MB
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "md",
            "png", "jpg", "jpeg", "webp", "zip", "ppt", "pptx"
    );

    private final AppProperties appProperties;
    private Path rootLocation;

    @PostConstruct
    public void init() {
        this.rootLocation = Paths.get(appProperties.getStorage().getBaseDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(rootLocation);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not initialize storage directory", ex);
        }
    }

    public StoredFile store(MultipartFile file, String folder) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("Uploaded file must not be empty");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new BusinessException("File exceeds maximum allowed size of 20 MB", HttpStatus.PAYLOAD_TOO_LARGE);
        }

        String originalName = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "file");
        if (originalName.contains("..")) {
            throw new BusinessException("Invalid file name");
        }

        String extension = extractExtension(originalName);
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new BusinessException("Unsupported file type: ." + extension);
        }

        String safeFolder = folder.replaceAll("[^a-zA-Z0-9/_-]", "");
        Path targetDir = rootLocation.resolve(safeFolder).normalize();
        if (!targetDir.startsWith(rootLocation)) {
            throw new BusinessException("Invalid storage folder");
        }

        try {
            Files.createDirectories(targetDir);
            String storedFilename = UUID.randomUUID() + "." + extension;
            Path targetFile = targetDir.resolve(storedFilename).normalize();
            if (!targetFile.startsWith(targetDir)) {
                throw new BusinessException("Invalid file target path");
            }
            Files.copy(file.getInputStream(), targetFile, StandardCopyOption.REPLACE_EXISTING);
            String relativePath = rootLocation.relativize(targetFile).toString().replace("\\", "/");
            return new StoredFile(originalName, relativePath, file.getContentType(), file.getSize());
        } catch (IOException ex) {
            throw new BusinessException("Failed to store file: " + ex.getMessage(), HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public Resource loadAsResource(String relativePath) {
        try {
            Path file = rootLocation.resolve(relativePath).normalize();
            if (!file.startsWith(rootLocation) || !Files.exists(file)) {
                throw new ResourceNotFoundException("Stored file not found");
            }
            Resource resource = new UrlResource(file.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new ResourceNotFoundException("Stored file is not readable");
            }
            return resource;
        } catch (MalformedURLException ex) {
            throw new ResourceNotFoundException("Stored file not found");
        }
    }

    private String extractExtension(String filename) {
        int idx = filename.lastIndexOf('.');
        if (idx < 0 || idx == filename.length() - 1) {
            throw new BusinessException("File must have a valid extension");
        }
        return filename.substring(idx + 1).toLowerCase();
    }

    public record StoredFile(String originalFileName, String storagePath, String contentType, long fileSize) {
    }
}

