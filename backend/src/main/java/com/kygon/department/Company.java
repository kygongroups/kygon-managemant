package com.kygon.department;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "company")
public class Company extends BaseEntity {
    @Column(nullable = false, length = 200)
    private String name;
    @Column(name = "legal_name")
    private String legalName;
    private String email;
    private String phone;
    private String website;
    private String address;
    @Column(name = "logo_url")
    private String logoUrl;
    @Column(name = "tax_id")
    private String taxId;
    @Column(name = "currency_code", nullable = false, length = 10)
    private String currencyCode = "INR";
    @Column(nullable = false, length = 100)
    private String timezone = "Asia/Kolkata";
    @Column(name = "fiscal_year_start_month", nullable = false)
    private int fiscalYearStartMonth = 1;
}

