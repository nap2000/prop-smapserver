/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

/*
 * Ingest module: send report files (xlsx, csv, pdf) to be applied to surveys, see what happened to them, and for
 * administrators, the mappings from report files to surveys.  Talks to /surveyKPI/ingest.
 *
 * Everything shown comes from files people send, so it is added to the page as text, never as html
 */
"use strict";

import $ from "jquery";
import globals from "./app/globals.js";
import localise from "./app/localise.js";
import { getLoggedInUser, setupUserProfile, handleLogout, htmlDecode } from "./app/common";

var gUserLocale = navigator.language;
if (typeof localStorage !== "undefined") {
	try {
		gUserLocale = localStorage.getItem('user_locale') || navigator.language;
	} catch (error) {
		gUserLocale = navigator.language;
	}
}
window.gUserLocale = gUserLocale;	// common.js reads this as a global

var API = "/surveyKPI/ingest";
var POLL_MS = 3000;					// How often the list is read while a file is being applied
var ACTIVE = ["queued", "processing", "applying"];

var gIsAdmin = false;
var gMappings = [];
var gEditId = 0;					// Mapping being edited, 0 for a new one
var gDeleteId = 0;
var gPoll;

$(document).ready(function () {

	if (typeof setTheme === "function") {
		setTheme();
	}
	localise.initLocale(gUserLocale).then(function () {
		setupUserProfile();
		localise.setlang();
	});

	getLoggedInUser(function () {
		gIsAdmin = globals.gIsAdministrator;
		$('.ing_admin_col').toggle(gIsAdmin);
		loadMappings();
		loadUploads();
	}, false, false, undefined);

	$('#ing_refresh').on('click', function (e) {
		e.preventDefault();
		loadMappings();
		loadUploads();
	});

	$('#ing_send').on('click', sendFile);

	$('#ing_uploads').on('click', 'tr[data-id]', function (e) {
		if ($(e.target).closest('a').length) {
			return;		// The download link
		}
		showUpload($(this).data('id'));
	});

	// Mappings
	$('#ing_new_mapping').on('click', function () {
		editMapping(null);
	});
	$('#ing_mappings').on('click', '.ing_edit', function () {
		getJson(API + '/mappings/' + $(this).closest('tr').data('id')).then(editMapping).catch(showFailure);
	});
	$('#ing_mappings').on('click', '.ing_delete', function () {
		var $tr = $(this).closest('tr');
		gDeleteId = $tr.data('id');
		$('#ing_delete_msg').text(text("ing_del_confirm", "Delete the mapping %s1?").replace("%s1", $tr.attr("data-name")));
		bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_delete_popup')).show();
	});
	$('#ing_delete_confirm').on('click', deleteMapping);
	$('#ing_mapping_save').on('click', saveMapping);
	$('#ing_test').on('click', testMapping);
});

/*
 * Requests
 */
function getJson(url) {
	return fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(read);
}

function send(method, url, body) {
	var headers = { 'X-Requested-With': 'XMLHttpRequest' };
	if (typeof body === "string") {
		headers['Content-Type'] = 'application/x-www-form-urlencoded';
	}
	return fetch(url, { method: method, credentials: 'same-origin', headers: headers, body: body }).then(read);
}

/*
 * The response as json, or an error with the server's message.  The server encodes its messages, so they are
 * decoded here and then added to the page as text
 */
function read(resp) {
	return resp.text().then(function (body) {
		if (!handleLogout(body)) {
			throw new Error("");
		}
		if (!resp.ok) {
			throw new Error(body ? htmlDecode(body) : "HTTP " + resp.status);
		}
		return body ? JSON.parse(body) : null;
	});
}

function showFailure(err) {
	if (err && err.message) {
		$('#ing_page_alert').text(err.message).show();
	}
}

function text(key, fallback) {
	return localise.set[key] || fallback;
}

/*
 * Uploads
 */
function loadUploads() {
	clearTimeout(gPoll);
	$('#ing_page_alert').hide();
	getJson(API + '/uploads').then(function (uploads) {
		showUploads(uploads || []);
		var busy = (uploads || []).some(function (u) { return ACTIVE.indexOf(u.status) >= 0; });
		if (busy) {
			gPoll = setTimeout(loadUploads, POLL_MS);
		}
	}).catch(showFailure);
}

function showUploads(uploads) {
	var $body = $('#ing_uploads').empty();
	$('#ing_no_uploads').toggle(uploads.length === 0);
	uploads.forEach(function (u) {
		var $tr = $('<tr></tr>').attr('data-id', u.id);
		$tr.append($('<td></td>').text(localTime(u.uploadTime)));
		var $name = $('<td></td>');
		if (u.fileKept) {
			$name.append($('<a></a>').attr('href', API + '/uploads/' + u.id + '/file').text(u.fileName || ""));
		} else {
			$name.text(u.fileName || "").append(' ',
				$('<span class="text-muted small"></span>').text("(" + text("ing_file_removed", "file removed") + ")"));
		}
		$tr.append($name);
		$tr.append($('<td></td>').text(u.mappingName ? u.mappingName + (u.mappingVersion ? " (" + u.mappingVersion + ")" : "") : ""));
		if (gIsAdmin) {
			$tr.append($('<td></td>').text(u.user || ""));
		}
		$tr.append($('<td></td>').append(statusBadge(u.status)));
		$tr.append($('<td class="text-end"></td>').text(u.status === "success" ? u.created : ""));
		$tr.append($('<td class="text-end"></td>').text(u.status === "success" ? u.updated : ""));
		$tr.append($('<td class="text-end"></td>').text(u.errorCount ? u.errorCount : ""));
		$body.append($tr);
	});
}

function statusBadge(status) {
	var cls = {
		queued: "bg-secondary", processing: "bg-info text-dark", applying: "bg-info text-dark",
		success: "bg-success", failed: "bg-danger"
	}[status] || "bg-secondary";
	return $('<span class="badge"></span>').addClass(cls).text(text("ing_st_" + status, status || ""));
}

function localTime(iso) {
	if (!iso) {
		return "";
	}
	var d = new Date(iso);
	return isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function sendFile() {
	var file = $('#ing_file')[0].files[0];
	if (!file) {
		sendAlert("alert-danger", text("ing_choose_file", "Choose a file to send"));
		return;
	}
	var fd = new FormData();
	fd.append("file", file);
	var mappingId = $('#ing_mapping_select').val();
	if (mappingId && mappingId !== "0") {
		fd.append("mappingId", mappingId);
	}
	$('#ing_send').prop('disabled', true);
	send('POST', API + '/uploads', fd).then(function () {
		sendAlert("alert-success", text("ing_sent", "The file has been sent and will be applied shortly"));
		$('#ing_file').val("");
		loadUploads();
	}).catch(function (err) {
		sendAlert("alert-danger", err.message);
	}).finally(function () {
		$('#ing_send').prop('disabled', false);
	});
}

function sendAlert(cls, msg) {
	$('#ing_send_alert').removeClass('alert-success alert-danger').addClass(cls).text(msg).show();
}

function showUpload(id) {
	getJson(API + '/uploads/' + id).then(function (u) {
		$('#ing_upload_title').text(u.fileName || "");
		var summary = text("ing_st_" + u.status, u.status) + " · " + localTime(u.uploadTime);
		if (u.mappingName) {
			summary += " · " + u.mappingName;
		}
		if (u.status === "success") {
			summary += " · " + text("ing_created", "Created") + ": " + u.created
				+ " · " + text("ing_updated", "Updated") + ": " + u.updated;
		}
		$('#ing_upload_summary').text(summary);
		var errors = u.errors || [];
		$('#ing_upload_errors_table').toggle(errors.length > 0);
		showErrors($('#ing_upload_errors'), errors);
		$('#ing_upload_download').attr('href', API + '/uploads/' + u.id + '/file').toggle(!!u.fileKept);
		bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_upload_popup')).show();
	}).catch(showFailure);
}

function showErrors($body, errors) {
	$body.empty();
	errors.forEach(function (e) {
		$body.append($('<tr></tr>')
			.append($('<td></td>').text(e.survey || ""))
			.append($('<td></td>').text(e.row ? e.row : ""))
			.append($('<td></td>').text(e.column || ""))
			.append($('<td></td>').text(e.message || "")));
	});
}

/*
 * Mappings
 */
function loadMappings() {
	getJson(API + '/mappings').then(function (mappings) {
		gMappings = mappings || [];
		var $select = $('#ing_mapping_select').empty();
		$select.append($('<option value="0"></option>').text(text("ing_auto", "Match by the file's rules")));
		gMappings.forEach(function (m) {
			if (m.active) {
				$select.append($('<option></option>').attr('value', m.id).text(m.name));
			}
		});
		if (gIsAdmin) {
			showMappings();
		}
	}).catch(showFailure);
}

function showMappings() {
	var $body = $('#ing_mappings').empty();
	gMappings.forEach(function (m) {
		var problems = m.problems || [];
		var $tr = $('<tr></tr>').attr('data-id', m.id).attr('data-name', m.name);
		$tr.append($('<td></td>').text(m.name));
		$tr.append($('<td></td>').text(m.fileType || ""));
		$tr.append($('<td></td>').text(m.version));
		$tr.append($('<td></td>').append(m.active ? $('<i class="fas fa-check text-success" aria-hidden="true"></i>') : ""));
		$tr.append($('<td></td>').append(problems.length
			? $('<span class="text-danger"></span>').text(problems.length).attr('title', problems.join("\n"))
			: ""));
		$tr.append($('<td></td>').text((m.changedTs || "") + (m.changedBy ? " · " + m.changedBy : "")));
		$tr.append($('<td class="text-end"></td>')
			.append($('<button type="button" class="btn btn-sm btn-outline-secondary me-1 ing_edit"></button>').text(text("c_edit", "Edit")))
			.append($('<button type="button" class="btn btn-sm btn-outline-danger ing_delete"></button>').text(text("c_del", "Delete"))));
		$body.append($tr);
	});
}

function newDefinition() {
	return {
		identify: [{ column: "" }],
		values: [],
		targets: [{
			survey: "",
			key: [""],
			rows: { sheet: "", headerRow: 1 },
			fields: [{ question: "", column: "" }]
		}]
	};
}

function editMapping(m) {
	gEditId = m ? m.id : 0;
	$('#ing_name').val(m ? m.name : "");
	$('#ing_file_type').val(m ? m.fileType : "xlsx");
	$('#ing_active').prop('checked', m ? m.active : true);
	$('#ing_definition').val(JSON.stringify(m && m.definition ? m.definition : newDefinition(), null, 2));
	showProblems(m ? m.problems : null);
	$('#ing_mapping_alert').hide();
	$('#ing_test_result').empty();
	$('#ing_test_file').val("");
	bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_mapping_popup')).show();
}

function showProblems(problems) {
	var $p = $('#ing_mapping_problems').empty();
	if (problems && problems.length) {
		var $ul = $('<ul class="mb-0"></ul>');
		problems.forEach(function (p) {
			$ul.append($('<li></li>').text(p));
		});
		$p.append($ul).show();
	} else {
		$p.hide();
	}
}

/*
 * The mapping in the editor, or null if its definition is not json
 */
function editedMapping() {
	var definition;
	try {
		definition = JSON.parse($('#ing_definition').val());
	} catch (e) {
		mappingAlert(text("ing_bad_json", "The definition is not valid JSON") + ": " + e.message);
		return null;
	}
	return {
		name: $('#ing_name').val().trim(),
		fileType: $('#ing_file_type').val(),
		active: $('#ing_active').is(':checked'),
		definition: definition
	};
}

function mappingAlert(msg) {
	$('#ing_mapping_alert').text(msg).show();
}

function saveMapping() {
	var m = editedMapping();
	if (!m) {
		return;
	}
	$('#ing_mapping_alert').hide();
	var body = "mapping=" + encodeURIComponent(JSON.stringify(m));
	var req = gEditId ? send('PUT', API + '/mappings/' + gEditId, body) : send('POST', API + '/mappings', body);
	req.then(function () {
		bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_mapping_popup')).hide();
		loadMappings();
	}).catch(function (err) {
		mappingAlert(err.message);
	});
}

function deleteMapping() {
	send('DELETE', API + '/mappings/' + gDeleteId).then(function () {
		bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_delete_popup')).hide();
		loadMappings();
	}).catch(function (err) {
		bootstrap.Modal.getOrCreateInstance(document.getElementById('ing_delete_popup')).hide();
		showFailure(err);
	});
}

/*
 * Dry run of a file with the mapping as it is in the editor.  Nothing is written
 */
function testMapping() {
	var file = $('#ing_test_file')[0].files[0];
	var m = editedMapping();
	if (!m) {
		return;
	}
	if (!file) {
		mappingAlert(text("ing_choose_file", "Choose a file to send"));
		return;
	}
	$('#ing_mapping_alert').hide();
	var fd = new FormData();
	fd.append("file", file);
	fd.append("mapping", JSON.stringify(m));
	$('#ing_test').prop('disabled', true);
	send('POST', API + '/test', fd).then(showTest).catch(function (err) {
		$('#ing_test_result').empty().append($('<div class="alert alert-danger"></div>').text(err.message));
	}).finally(function () {
		$('#ing_test').prop('disabled', false);
	});
}

function showTest(r) {
	var $out = $('#ing_test_result').empty();
	showProblems(r.problems);
	if (r.problems && r.problems.length) {
		$out.append($('<div class="alert alert-warning"></div>').text(text("ing_fix_problems", "Fix the problems with the mapping, then test again")));
		return;
	}
	if (r.ruleFailed) {
		$out.append($('<div class="alert alert-warning"></div>')
			.text(text("ing_rule_failed", "The file does not match this mapping's rules") + ": " + r.ruleFailed));
	}
	var errors = r.errors || [];
	var summary = text("ing_test_summary", "%s1 records would be created and %s2 updated")
		.replace("%s1", r.creates).replace("%s2", r.updates);
	$out.append($('<div class="alert"></div>').addClass(errors.length ? "alert-danger" : "alert-success")
		.text(errors.length
			? text("ing_test_errors", "%s1 errors: the file would not be applied").replace("%s1", errors.length + (r.errorsTruncated ? "+" : ""))
			: summary));

	if (errors.length) {
		var $et = $('<table class="table table-sm"></table>');
		$et.append($('<thead></thead>').append($('<tr></tr>')
			.append($('<th></th>').text(text("c_survey", "Survey")))
			.append($('<th></th>').text(text("ing_row", "Row")))
			.append($('<th></th>').text(text("ing_column", "Column")))
			.append($('<th></th>').text(text("c_error", "Error")))));
		var $eb = $('<tbody></tbody>');
		showErrors($eb, errors);
		$out.append($('<div class="ing-scroll mb-3"></div>').append($et.append($eb)));
	}

	var records = r.records || [];
	if (records.length) {
		if (r.recordCount > records.length) {
			$out.append($('<p class="text-muted small"></p>').text(text("ing_records_shown", "The first %s1 of %s2 records are shown")
				.replace("%s1", records.length).replace("%s2", r.recordCount)));
		}
		var $t = $('<table class="table table-sm"></table>');
		$t.append($('<thead></thead>').append($('<tr></tr>')
			.append($('<th></th>').text(text("c_survey", "Survey")))
			.append($('<th></th>').text(text("ing_row", "Row")))
			.append($('<th></th>').text(text("ing_key", "Key")))
			.append($('<th></th>').text(text("ing_action", "Action")))
			.append($('<th></th>').text(text("ing_values", "Values")))));
		var $b = $('<tbody></tbody>');
		records.forEach(function (rec) {
			var values = Object.keys(rec.values || {}).map(function (q) {
				return q + " = " + rec.values[q];
			}).join("; ");
			$b.append($('<tr></tr>')
				.append($('<td></td>').text(rec.surveyName || rec.survey || ""))
				.append($('<td></td>').text(rec.row ? rec.row : ""))
				.append($('<td></td>').text(rec.key || ""))
				.append($('<td></td>').text(rec.existingInstanceId ? text("ing_update", "Update") : text("ing_create", "Create")))
				.append($('<td class="small"></td>').text(values)));
		});
		$out.append($('<div class="ing-scroll"></div>').append($t.append($b)));
	}
}
