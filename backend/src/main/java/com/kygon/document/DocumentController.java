package com.kygon.document;

import com.kygon.audit.AuditService;
import com.kygon.client.Client;
import com.kygon.client.ClientRepository;
import com.kygon.common.ApiResponse;
import com.kygon.common.FileStorageService;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.project.Project;
import com.kygon.project.ProjectRepository;
import com.kygon.security.SecurityUtils;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/documents")
@RequiredArgsConstructor
public class DocumentController {

    private static final Set<String> VALID_CATEGORIES = Set.of(
            "EMPLOYEE", "PROJECT", "CLIENT", "AGREEMENT", "PROPOSAL", "INVOICE", "COMPANY"
    );
    private static final Set<String> VALID_SCOPES = Set.of("INTERNAL", "CLIENT_SHARED", "RESTRICTED");

    private final DocumentRepository documentRepository;
    private final DocumentVersionRepository versionRepository;
    private final ClientRepository clientRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final AuditService auditService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<List<DocumentDto>> list(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Boolean archived,
            @RequestParam(required = false) String search) {

        List<Document> docs = documentRepository.findAllByOrderByUpdatedAtDesc().stream()
                .filter(this::canReadDocument)
                .toList();

        if (archived != null) {
            docs = docs.stream().filter(d -> d.isArchived() == archived).toList();
        }
        if (category != null && !category.isBlank()) {
            String cat = category.trim().toUpperCase();
            docs = docs.stream().filter(d -> cat.equals(d.getCategory())).toList();
        }
        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase();
            docs = docs.stream().filter(d -> d.getTitle().toLowerCase().contains(q)).toList();
        }

        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        return ApiResponse.ok(docs.stream().map(d -> toDto(d, userNames)).toList());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<DocumentDto> upload(
            @RequestParam("title") String title,
            @RequestParam("category") String category,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) UUID entityId,
            @RequestParam(defaultValue = "INTERNAL") String accessScope,
            @RequestParam("file") MultipartFile file) {

        String cat = category.trim().toUpperCase();
        if (!VALID_CATEGORIES.contains(cat)) {
            throw new BusinessException("Invalid document category: " + category);
        }
        String scope = accessScope.trim().toUpperCase();
        if (!VALID_SCOPES.contains(scope)) {
            throw new BusinessException("Invalid access scope: " + accessScope);
        }

        var stored = fileStorageService.store(file, "documents/" + cat.toLowerCase());

        Document doc = new Document();
        doc.setTitle(title.trim());
        doc.setCategory(cat);
        doc.setEntityType(entityType != null && !entityType.isBlank() ? entityType.trim().toUpperCase() : null);
        doc.setEntityId(entityId);
        doc.setAccessScope(scope);
        doc.setArchived(false);
        doc.setCurrentVersion(1);
        doc.setUploadedById(SecurityUtils.currentUserId());
        Document savedDoc = documentRepository.save(doc);

        DocumentVersion ver = new DocumentVersion();
        ver.setDocumentId(savedDoc.getId());
        ver.setVersionNumber(1);
        ver.setFileName(stored.originalFileName());
        ver.setStoragePath(stored.storagePath());
        ver.setContentType(stored.contentType());
        ver.setFileSize(stored.fileSize());
        ver.setUploadedById(SecurityUtils.currentUserId());
        ver.setUploadedAt(Instant.now());
        versionRepository.save(ver);

        auditService.log("UPLOAD_DOCUMENT", "DOCUMENT", savedDoc.getId().toString(),
                "Uploaded document '" + savedDoc.getTitle() + "' v1 (" + stored.originalFileName() + ")");
        return ApiResponse.ok("Document uploaded", toDto(savedDoc, Map.of()));
    }

    @PostMapping("/{id}/versions")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<DocumentDto> uploadVersion(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
        Document doc = documentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        if (!canReadDocument(doc)) {
            throw new AccessDeniedException("Forbidden");
        }
        int nextVer = doc.getCurrentVersion() + 1;
        var stored = fileStorageService.store(file, "documents/" + doc.getCategory().toLowerCase());

        DocumentVersion ver = new DocumentVersion();
        ver.setDocumentId(id);
        ver.setVersionNumber(nextVer);
        ver.setFileName(stored.originalFileName());
        ver.setStoragePath(stored.storagePath());
        ver.setContentType(stored.contentType());
        ver.setFileSize(stored.fileSize());
        ver.setUploadedById(SecurityUtils.currentUserId());
        ver.setUploadedAt(Instant.now());
        versionRepository.save(ver);

        doc.setCurrentVersion(nextVer);
        Document saved = documentRepository.save(doc);

        auditService.log("UPLOAD_DOCUMENT_VERSION", "DOCUMENT", id.toString(),
                "Uploaded v" + nextVer + " of " + doc.getTitle());
        return ApiResponse.ok("New version uploaded", toDto(saved, Map.of()));
    }

    @GetMapping("/{id}/versions")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<List<DocumentVersionDto>> versions(@PathVariable UUID id) {
        Document doc = documentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        if (!canReadDocument(doc)) {
            throw new AccessDeniedException("You do not have permission to view this document");
        }
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        List<DocumentVersionDto> list = versionRepository.findAllByDocumentIdOrderByVersionNumberDesc(id).stream()
                .map(v -> DocumentVersionDto.builder()
                        .id(v.getId())
                        .versionNumber(v.getVersionNumber())
                        .fileName(v.getFileName())
                        .contentType(v.getContentType())
                        .fileSize(v.getFileSize())
                        .uploadedByName(userNames.getOrDefault(v.getUploadedById(), "User"))
                        .uploadedAt(v.getUploadedAt())
                        .build())
                .toList();
        return ApiResponse.ok(list);
    }

    @PatchMapping("/{id}/archive")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<DocumentDto> archive(@PathVariable UUID id, @RequestParam(defaultValue = "true") boolean archived) {
        Document doc = documentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        doc.setArchived(archived);
        Document saved = documentRepository.save(doc);
        auditService.log(archived ? "ARCHIVE_DOCUMENT" : "RESTORE_DOCUMENT", "DOCUMENT", id.toString(),
                (archived ? "Archived " : "Restored ") + doc.getTitle());
        return ApiResponse.ok(archived ? "Document archived" : "Document restored", toDto(saved, Map.of()));
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional(readOnly = true)
    public ResponseEntity<Resource> download(@PathVariable UUID id, @RequestParam(required = false) Integer version) {
        Document doc = documentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        if (!canReadDocument(doc)) {
            throw new AccessDeniedException("You do not have permission to download this document");
        }
        int targetVersion = version != null ? version : doc.getCurrentVersion();
        DocumentVersion ver = versionRepository.findByDocumentIdAndVersionNumber(id, targetVersion)
                .orElseThrow(() -> new ResourceNotFoundException("Document version not found"));

        Resource resource = fileStorageService.loadAsResource(ver.getStoragePath());
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (ver.getContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(ver.getContentType());
            } catch (Exception ignored) {
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + ver.getFileName() + "\"")
                .body(resource);
    }

    private boolean canReadDocument(Document doc) {
        if (SecurityUtils.isSuperAdmin() || SecurityUtils.isManager()) {
            if ("RESTRICTED".equals(doc.getAccessScope())) {
                return SecurityUtils.isSuperAdmin() || SecurityUtils.currentUserId().equals(doc.getUploadedById());
            }
            return true;
        }
        if (SecurityUtils.isClient()) {
            if (!"CLIENT_SHARED".equals(doc.getAccessScope())) {
                return false;
            }
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            if (self == null) {
                return false;
            }
            if ("CLIENT".equals(doc.getEntityType()) && self.getId().equals(doc.getEntityId())) {
                return true;
            }
            if ("PROJECT".equals(doc.getEntityType()) && doc.getEntityId() != null) {
                Project proj = projectRepository.findById(doc.getEntityId()).orElse(null);
                return proj != null && self.getId().equals(proj.getClientId());
            }
            return false;
        }
        return false;
    }

    private DocumentDto toDto(Document d, Map<UUID, String> userNames) {
        DocumentVersion latest = versionRepository.findByDocumentIdAndVersionNumber(d.getId(), d.getCurrentVersion()).orElse(null);
        String uploaderName = userNames.getOrDefault(d.getUploadedById(),
                userRepository.findById(d.getUploadedById()).map(User::getFullName).orElse("User"));
        return DocumentDto.builder()
                .id(d.getId())
                .title(d.getTitle())
                .category(d.getCategory())
                .entityType(d.getEntityType())
                .entityId(d.getEntityId())
                .accessScope(d.getAccessScope())
                .archived(d.isArchived())
                .currentVersion(d.getCurrentVersion())
                .fileName(latest != null ? latest.getFileName() : null)
                .fileSize(latest != null ? latest.getFileSize() : 0L)
                .contentType(latest != null ? latest.getContentType() : null)
                .uploadedByName(uploaderName)
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt())
                .build();
    }

    @Data
    @Builder
    public static class DocumentDto {
        private UUID id;
        private String title;
        private String category;
        private String entityType;
        private UUID entityId;
        private String accessScope;
        private boolean archived;
        private int currentVersion;
        private String fileName;
        private long fileSize;
        private String contentType;
        private String uploadedByName;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    @Builder
    public static class DocumentVersionDto {
        private UUID id;
        private int versionNumber;
        private String fileName;
        private String contentType;
        private long fileSize;
        private String uploadedByName;
        private Instant uploadedAt;
    }
}

