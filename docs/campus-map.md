# JSS STU directory and incident map

The directory contains 17 academic departments from the university's [programmes page](https://www.jssstuniv.in/Aboutprogrammes). AI/ML and CSBS programmes are not treated as separate departments. Names and source links are stored with each imported record.

Ten named campus places plus the Mysuru campus parent are included: Golden Jubilee Bhavan, SJCE Block, Central Library, Boys Hostel, Girls Hostel, Cricket Ground, Football Court, Volleyball Court, SJCE-STEP, and Bank & ATM. Sources are the [university website](https://www.jssstuniv.in/), [campus layout](https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Green_Audit_Report_2022.pdf#page=21), and [energy audit](https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Energy-Audit-Report-2022-2023.pdf#page=15). These are named reference places, not a claim to cover every room or building. Staff can extend the hierarchy.

## Import

Configure `backend/.env`, then run `npm run import:campus -w backend`. Super administrators can also use **Sync college directory** in Departments or Locations & QR. Repeated imports do not duplicate records or overwrite edited names, active status, or pins. Existing records with matching department names are reused.

## Location QR codes

In **Locations & QR**, select **Create QR** on an active location. The code opens immediately in a dialog. Download the PNG, print a location poster, or open the report form to check that the location is preselected. Escape closes the dialog and returns keyboard focus to the button.

The destination uses the backend's `FRONTEND_URL`. A `localhost` URL works only on the same computer; phone scans require a reachable hosted website address. Configure that address before generating posters for campus use. The dialog flags local-only links.

## Use the map

1. Sign in as a super administrator or management administrator.
2. Open **Campus map** (`/admin/map`) and select a report. Filter by status or page through reports as needed.
3. View the place in Google Maps. A place search or campus overview is explicitly labelled as unconfirmed.
4. To confirm an incident location, open Google Maps, right-click the actual spot, and copy its latitude and longitude.
5. Expand **Set the exact incident pin**, paste the coordinates, add a short location note, and save.
6. The confirmed pin is shown for that report, with a Google Maps link and walking directions. Staff can update or remove it later.

The same location panel appears on each report's management page. No Google API key is needed for these embed/search links; loading the map requires an internet connection. Only a campus/place query or coordinates are sent in map URLs, not report descriptions or reporter contact details.

## Access and accuracy

Map endpoints require an authenticated management role. Maintenance accounts, public issue pages, and private reporter tracking responses do not receive incident coordinates. Pin changes require CSRF protection, an audit entry, and an optimistic version check. A coordinate range checks the campus vicinity, not legal campus boundaries.

The campus overview uses the university's [environmental audit coordinates](https://uploads.naac.jssstuniv.in/AQAR/2425/CRITERIA7/7.1/7.1.6/Environmental-Audit-Report-2024-2025.pdf). No exact building or incident coordinates are invented. A confirmed incident pin must be supplied by staff.

## API additions

| Endpoint                                        | Access              | Purpose                              |
| ----------------------------------------------- | ------------------- | ------------------------------------ |
| `POST /api/v1/admin/directory/import`           | Super administrator | Idempotent directory import          |
| `GET /api/v1/admin/map?page=1&status=Submitted` | Management roles    | Paginated issue map data             |
| `GET /api/v1/admin/issues/:id/map`              | Management roles    | Location context and current version |
| `PATCH /api/v1/admin/issues/:id/map`            | Management roles    | Confirm/update/remove incident pin   |

Pin update body: `{ "version": 0, "point": { "latitude": 12.3141056, "longitude": 76.6130556, "note": "Replace with an actual verified location note" } }`. These example coordinates represent the campus context, not a real incident. Set `point` to `null` to remove an existing pin. A stale version returns HTTP 409.
